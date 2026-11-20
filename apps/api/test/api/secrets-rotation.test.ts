import { Test } from '@nestjs/testing'
import type { TestingModule } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { CliModule } from '../../src/cli/cli.module.js'
import { parseRotateArgs, secretsRotate } from '../../src/cli/secrets-rotate.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import { parseEnv } from '../../src/config/env.js'
import { open, seal } from '../../src/crypto/secret-box.js'
import { SecretBoxService } from '../../src/crypto/secret-box.service.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { SealedValuesRepo } from '../../src/secrets/sealed-values.repo.js'
import { SecretsRotationService } from '../../src/secrets/secrets-rotation.service.js'
import { TEST_ENCRYPTION_KEY } from '../support/test-env.js'

const OLD_KEY = TEST_ENCRYPTION_KEY
const NEW_KEY = Buffer.alloc(32, 9).toString('base64')
const OTHER_KEY = Buffer.alloc(32, 11).toString('base64')
const buffer = (key: string): Buffer => Buffer.from(key, 'base64')

type Keys = { current: string; previous?: string }

const build = async (keys: Keys): Promise<TestingModule> => {
  const moduleRef = await Test.createTestingModule({ imports: [CliModule] })
    .overrideProvider(APP_CONFIG)
    .useValue({
      ...parseEnv(process.env),
      APP_ENCRYPTION_KEY: keys.current,
      APP_ENCRYPTION_KEY_PREVIOUS: keys.previous,
    })
    .compile()
  await moduleRef.init()

  return moduleRef
}

describe('rotation de la clé de chiffrement', () => {
  let prisma: PrismaService
  let base: TestingModule
  let projectId: string
  let userId: string
  let connectionId: string
  let linkId: string
  let webhookId: string
  const apps: TestingModule[] = []

  const start = async (keys: Keys): Promise<TestingModule> => {
    const moduleRef = await build(keys)
    apps.push(moduleRef)

    return moduleRef
  }

  /** Les valeurs de ces lignes, toutes chiffrées avec l'ancienne clé. */
  const sealWithOld = async (): Promise<void> => {
    const sealed = (text: string): string => seal(text, buffer(OLD_KEY))
    await prisma.totpCredential.update({
      where: { userId },
      data: { secretEncrypted: sealed('totp-secret') },
    })
    await prisma.gitlabConnection.update({
      where: { id: connectionId },
      data: { tokenSealed: sealed('glpat-token') },
    })
    await prisma.gitlabLink.update({
      where: { id: linkId },
      data: { hookSecretSealed: sealed('hook-secret') },
    })
    await prisma.webhook.update({
      where: { id: webhookId },
      data: { secretSealed: sealed('whsec') },
    })
  }

  const mine = async (): Promise<string[]> => [
    (await prisma.totpCredential.findUniqueOrThrow({ where: { userId } })).secretEncrypted,
    (await prisma.gitlabConnection.findUniqueOrThrow({ where: { id: connectionId } })).tokenSealed,
    (await prisma.gitlabLink.findUniqueOrThrow({ where: { id: linkId } })).hookSecretSealed ?? '',
    (await prisma.webhook.findUniqueOrThrow({ where: { id: webhookId } })).secretSealed,
  ]
  const PLAINTEXTS = ['totp-secret', 'glpat-token', 'hook-secret', 'whsec']

  const opensWith = async (key: string): Promise<boolean[]> =>
    (await mine()).map((value) => {
      try {
        return open(value, buffer(key)) !== ''
      } catch {
        return false
      }
    })

  const run = async (
    moduleRef: TestingModule,
    args: string[] = [],
  ): Promise<{ code: number; lines: string[] }> => {
    const lines: string[] = []
    const code = await secretsRotate(moduleRef, parseRotateArgs(args), (line) => lines.push(line))

    return { code, lines }
  }

  beforeAll(async () => {
    base = await start({ current: OLD_KEY })
    prisma = base.get(PrismaService)
    const user = await prisma.user.create({
      data: { email: 'rotation@example.test', displayName: 'Rotation' },
    })
    userId = user.id
    await prisma.totpCredential.create({ data: { userId, secretEncrypted: 'x' } })
    projectId = (await prisma.project.create({ data: { key: 'OPSROT', name: 'Rotation' } })).id
    connectionId = (
      await prisma.gitlabConnection.create({
        data: {
          name: 'Rotation',
          baseUrl: 'https://gitlab.example.test',
          tokenSealed: 'x',
          tokenHint: 'oken',
          botUserId: 1,
          botUsername: 'bot',
          botName: 'Bot',
        },
      })
    ).id
    linkId = (
      await prisma.gitlabLink.create({
        data: {
          projectId,
          connectionId,
          gitlabProjectId: 4242,
          path: 'g/p',
          name: 'p',
          webUrl: 'https://gitlab.example.test/g/p',
          hookSecretSealed: 'x',
        },
      })
    ).id
    webhookId = (
      await prisma.webhook.create({
        data: {
          projectId,
          name: 'Rotation',
          url: 'https://hooks.example.test/x',
          events: [],
          secretSealed: 'x',
        },
      })
    ).id
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await sealWithOld()
  })

  afterAll(async () => {
    await prisma.gitlabLink.deleteMany({ where: { id: linkId } })
    await prisma.gitlabConnection.deleteMany({ where: { id: connectionId } })
    await prisma.webhook.deleteMany({ where: { id: webhookId } })
    await prisma.project.deleteMany({ where: { id: projectId } })
    await prisma.user.deleteMany({ where: { id: userId } })
    for (const moduleRef of apps) {
      await moduleRef.close()
    }
  })

  it('accepte les valeurs des deux clés pendant la fenêtre, et ne chiffre qu avec la clé actuelle', async () => {
    await sealWithOld()
    const window = await start({ current: NEW_KEY, previous: OLD_KEY })
    const box = window.get(SecretBoxService)

    expect(box.open((await mine())[0]!)).toBe('totp-secret')
    expect(box.stateOf((await mine())[0]!)).toBe('previous')
    const fresh = box.seal('nouveau')
    expect(box.stateOf(fresh)).toBe('current')
    expect(open(fresh, buffer(NEW_KEY))).toBe('nouveau')
    expect(() => open(fresh, buffer(OLD_KEY))).toThrow()
  })

  it('réécrit chaque emplacement avec la clé actuelle ; l ancienne clé seule n ouvre plus rien ensuite', async () => {
    await sealWithOld()
    const window = await start({ current: NEW_KEY, previous: OLD_KEY })
    const before = await mine()

    const { code, lines } = await run(window)

    expect(code).toBe(0)
    expect(lines.at(-1)).toContain('Terminé')
    const after = await mine()
    expect(after.every((value, index) => value !== before[index])).toBe(true)
    expect(await opensWith(NEW_KEY)).toEqual([true, true, true, true])
    expect(await opensWith(OLD_KEY)).toEqual([false, false, false, false])
    const plain = after.map((value) => open(value, buffer(NEW_KEY)))
    expect(plain).toEqual(PLAINTEXTS)
    // Sans ancienne clé, la nouvelle suffit.
    const alone = await start({ current: NEW_KEY })
    expect(alone.get(SecretBoxService).open(after[1]!)).toBe('glpat-token')
    // Une seconde passe ne réécrit plus rien.
    const again = await run(window)
    expect(again.code).toBe(0)
    expect(await mine()).toEqual(after)
  })

  it('compte par emplacement, et un simple contrôle n écrit rien', async () => {
    await sealWithOld()
    const window = await start({ current: NEW_KEY, previous: OLD_KEY })
    const before = await mine()

    const checked = await run(window, ['--check'])
    const summary = await run(window, ['--summary'])

    expect(checked.code).toBe(1)
    expect(checked.lines.some((line) => line.startsWith('webhook.secret : '))).toBe(true)
    expect(
      checked.lines.some((line) => /gitlab\.connection-token : \d+ valeur\(s\)/.test(line)),
    ).toBe(true)
    expect(summary.lines).toHaveLength(1)
    expect(summary.lines[0]).toMatch(/^\d+ \d+ 0$/)
    expect(await mine()).toEqual(before)
  })

  it('reprend après une interruption sans refaire ce qui est fait', async () => {
    await sealWithOld()
    const window = await start({ current: NEW_KEY, previous: OLD_KEY })
    const repo = window.get(SealedValuesRepo)
    const original = repo.rekeyBatch.bind(repo)
    let batches = 0
    vi.spyOn(repo, 'rekeyBatch').mockImplementation((...args) => {
      batches += 1
      if (batches === 3) {
        return Promise.reject(new Error('interruption'))
      }

      return original(...args)
    })

    await expect(window.get(SecretsRotationService).rotate()).rejects.toThrow('interruption')
    const half = await opensWith(NEW_KEY)
    expect(half.some(Boolean)).toBe(true)
    expect(half.every(Boolean)).toBe(false)
    // Rien n'est perdu : chaque valeur s'ouvre encore avec l'une des deux clés.
    const either = (await mine()).map((value) => window.get(SecretBoxService).stateOf(value))
    expect(either.every((state) => state !== 'unreadable')).toBe(true)

    vi.restoreAllMocks()
    const resumed = await run(window)

    expect(resumed.code).toBe(0)
    expect(await opensWith(NEW_KEY)).toEqual([true, true, true, true])
  })

  it('signale par emplacement une mauvaise ancienne clé, refuse de conclure et ne détruit rien', async () => {
    await sealWithOld()
    const wrong = await start({ current: NEW_KEY, previous: OTHER_KEY })
    const before = await mine()

    const { code, lines } = await run(wrong)

    expect(code).toBe(1)
    expect(lines.some((line) => line.startsWith('Inachevé'))).toBe(true)
    for (const id of [
      'totp.secret',
      'gitlab.connection-token',
      'gitlab.link-hook-secret',
      'webhook.secret',
    ]) {
      expect(lines.find((line) => line.startsWith(`${id} : `))).toMatch(/[1-9]\d* illisible\(s\)/)
    }
    expect(await mine()).toEqual(before)
    expect(await opensWith(OLD_KEY)).toEqual([true, true, true, true])
    // Avec la bonne ancienne clé, la même commande aboutit.
    const right = await start({ current: NEW_KEY, previous: OLD_KEY })
    expect((await run(right)).code).toBe(0)
  })

  it('refuse une valeur chiffrée avec une clé inconnue, sans la toucher, quand aucune ancienne clé n est donnée', async () => {
    await sealWithOld()
    const alone = await start({ current: NEW_KEY })
    const before = await mine()

    const { code, lines } = await run(alone)

    expect(code).toBe(1)
    expect(lines.some((line) => line.includes('Aucune ancienne clé'))).toBe(true)
    expect(await mine()).toEqual(before)
  })
})
