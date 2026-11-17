import { Test } from '@nestjs/testing'
import type { TestingModule } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { adminInvite } from '../../src/cli/admin-invite.js'
import { adminReset } from '../../src/cli/admin-reset.js'
import { CliModule } from '../../src/cli/cli.module.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { InvitationService } from '../../src/identity/invitation.service.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { FakeMailTransport, tokenOfLink } from '../support/accounts.js'
import { clearInstanceAdmins, grantInstanceAdmin } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'cli-admin@example.test'

describe('commande admin:invite', () => {
  let moduleRef: TestingModule
  let prisma: PrismaService
  const mail = new FakeMailTransport()

  const run = async (email: string): Promise<{ code: number; lines: string[] }> => {
    const lines: string[] = []
    const code = await adminInvite(moduleRef, email, (line) => lines.push(line))

    return { code, lines }
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ imports: [CliModule] })
      .overrideProvider(MAIL_TRANSPORT)
      .useValue(mail)
      .compile()
    await moduleRef.init()
    prisma = moduleRef.get(PrismaService)
  })

  afterAll(async () => {
    await moduleRef.close()
  })

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(moduleRef.get(ValkeyService).client)
  })

  // Les autres suites ne laissent aucun administrateur actif ; la commande dépend de cet état global.
  const withoutActiveAdmin = async (): Promise<void> => {
    await clearInstanceAdmins(prisma)
  }

  it("crée une invitation d'administrateur et affiche le lien", async () => {
    await withoutActiveAdmin()

    const { code, lines } = await run(` ${EMAIL.toUpperCase()} `)

    expect(code).toBe(0)
    const link = lines.find((line) => line.startsWith('Lien : '))!.slice('Lien : '.length)
    const open = await moduleRef.get(InvitationService).findOpenByToken(tokenOfLink(link))
    expect(open).toMatchObject({ email: EMAIL, grantsAdmin: true })
    expect(lines.join('\n')).toContain('Courriel : envoyé')
    expect(mail.sent.at(-1)?.text).toContain(link)
  })

  it("refuse dès qu'un administrateur actif existe, sans rien créer", async () => {
    await withoutActiveAdmin()
    const active = await prisma.user.create({
      data: { email: 'actif@example.test', displayName: 'Actif', status: 'active' },
    })
    await grantInstanceAdmin(prisma, active.id)

    const { code, lines } = await run(EMAIL)

    expect(code).toBe(1)
    expect(lines.join('\n')).toMatch(/Refusé : un administrateur actif existe déjà/)
    expect(lines.join('\n')).not.toContain('/invitation/')
    expect(await prisma.user.count({ where: { email: EMAIL } })).toBe(0)
  })

  it('compte comme administrateur actif seulement un compte actif : un invité ne bloque pas', async () => {
    await withoutActiveAdmin()
    const invited = await prisma.user.create({
      data: { email: 'invite@example.test', displayName: 'Invité', status: 'invited' },
    })
    await grantInstanceAdmin(prisma, invited.id)

    expect((await run(EMAIL)).code).toBe(0)
  })

  it('refuse une adresse invalide et une adresse qui a déjà un compte actif', async () => {
    await withoutActiveAdmin()
    await prisma.user.create({ data: { email: EMAIL, displayName: 'Déjà là', status: 'active' } })

    const invalid = await run('pas une adresse')
    const existing = await run(EMAIL)

    expect([invalid.code, existing.code]).toEqual([1, 1])
    expect(invalid.lines.join('\n')).toMatch(/invalide/)
    expect(existing.lines.join('\n')).toMatch(/existe déjà/)
  })

  describe('admin:reset', () => {
    const reset = async (email: string): Promise<{ code: number; lines: string[] }> => {
      const lines: string[] = []
      const code = await adminReset(moduleRef, email, (line) => lines.push(line))

      return { code, lines }
    }

    it("crée le lien de réinitialisation d'un compte actif, même avec un administrateur actif", async () => {
      const user = await prisma.user.create({
        data: { email: EMAIL, displayName: 'Actif', status: 'active' },
      })
      await grantInstanceAdmin(prisma, user.id)

      const { code, lines } = await reset(` ${EMAIL.toUpperCase()} `)

      expect(code).toBe(0)
      const link = lines.find((line) => line.startsWith('Lien : '))!.slice('Lien : '.length)
      const row = await prisma.invitation.findFirstOrThrow({ where: { email: EMAIL } })
      expect(row.purpose).toBe('reset')
      expect(lines.join('\n')).toContain('Courriel : envoyé')
      expect(mail.sent.at(-1)?.text).toContain(link)
    })

    it('refuse un compte inconnu, invité ou désactivé, sans créer de lien', async () => {
      await prisma.user.create({ data: { email: EMAIL, displayName: 'Invité', status: 'invited' } })
      await prisma.user.create({
        data: { email: 'off@example.test', displayName: 'Off', status: 'deactivated' },
      })

      const results = [
        await reset('inconnu@example.test'),
        await reset(EMAIL),
        await reset('off@example.test'),
      ]

      expect(results.map((result) => result.code)).toEqual([1, 1, 1])
      expect(results[1]!.lines.join('\n')).toMatch(/Seul un compte actif/)
      expect(await prisma.invitation.count({ where: { purpose: 'reset' } })).toBe(0)
    })
  })
})
