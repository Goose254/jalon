import { Readable } from 'node:stream'

import { Test } from '@nestjs/testing'
import type { TestingModule } from '@nestjs/testing'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  AttachmentMissingError,
  AttachmentStorage,
} from '../../src/attachments/attachment-storage.js'
import { CliModule } from '../../src/cli/cli.module.js'
import { maintenanceRun, parseMaintenanceArgs } from '../../src/cli/maintenance-run.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { MaintenancePurgeRepo } from '../../src/maintenance/maintenance-purge.repo.js'
import {
  MaintenanceRunner,
  RETRY_AFTER_MS,
} from '../../src/maintenance/maintenance-runner.service.js'
import { MaintenanceScheduler } from '../../src/maintenance/maintenance-scheduler.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { flushTestValkey } from '../support/valkey-test.js'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-11-20T12:00:00Z')
const ago = (days: number): Date => new Date(NOW.getTime() - days * DAY)

describe('maintenance planifiée', () => {
  let moduleRef: TestingModule
  let prisma: PrismaService
  let runner: MaintenanceRunner
  let storage: AttachmentStorage
  let valkey: ValkeyService
  let userId: string
  let projectId: string
  let issueId: string
  let tokenUserId: string
  let tokenId: string
  let spaceId: string

  const notification = (readAt: Date | null): Promise<unknown> =>
    prisma.notification.create({
      data: { recipientId: userId, kind: 'comment', issueId, readAt },
    })

  const saveFile = async (): Promise<string> =>
    (await storage.save(Readable.from([Buffer.from('contenu')]), 1024)).key

  const page = (title: string, archivedAt: Date | null, parentId: string | null = null) =>
    prisma.page.create({
      data: { spaceId, title, parentId, archivedAt, contentJson: { type: 'doc', content: [] } },
    })

  const attach = (pageId: string, storageKey: string): Promise<unknown> =>
    prisma.pageAttachment.create({
      data: {
        pageId,
        fileName: 'a.txt',
        contentType: 'text/plain',
        size: 7,
        sha256: 'x'.repeat(64),
        storageKey,
      },
    })

  const exists = async (key: string): Promise<boolean> => {
    try {
      ;(await storage.open(key)).destroy()

      return true
    } catch (error) {
      if (error instanceof AttachmentMissingError) {
        return false
      }
      throw error
    }
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ imports: [CliModule] }).compile()
    await moduleRef.init()
    prisma = moduleRef.get(PrismaService)
    runner = moduleRef.get(MaintenanceRunner)
    storage = moduleRef.get(AttachmentStorage)
    valkey = moduleRef.get(ValkeyService)
    await flushTestValkey(valkey.client)
    userId = (
      await prisma.user.create({ data: { email: 'maintenance@example.test', displayName: 'M' } })
    ).id
    tokenUserId = (
      await prisma.user.create({
        data: { email: 'maintenance-sa@example.test', displayName: 'SA', kind: 'service_account' },
      })
    ).id
    await prisma.serviceAccount.create({ data: { id: tokenUserId } })
    tokenId = (
      await prisma.apiToken.create({
        data: {
          serviceAccountId: tokenUserId,
          name: 'm',
          tokenHash: 'maintenance-hash',
          lastFour: 'abcd',
          expiresAt: new Date(NOW.getTime() + DAY),
        },
      })
    ).id
    projectId = (await prisma.project.create({ data: { key: 'OPSMNT', name: 'Maintenance' } })).id
    const type = await prisma.issueType.create({ data: { projectId, name: 'Tâche' } })
    const status = await prisma.issueStatus.create({
      data: { projectId, name: 'À faire', category: 'todo' },
    })
    issueId = (
      await prisma.issue.create({
        data: { projectId, number: 1, typeId: type.id, statusId: status.id, title: 'T' },
      })
    ).id
    spaceId = (await prisma.space.create({ data: { key: 'OPSMNT', name: 'Maintenance' } })).id
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await prisma.notification.deleteMany({ where: { issueId } })
    await prisma.apiIdempotency.deleteMany({ where: { tokenId } })
    await prisma.page.deleteMany({ where: { spaceId } })
    await prisma.maintenanceJobRun.deleteMany({})
    await flushTestValkey(valkey.client)
  })

  afterAll(async () => {
    await prisma.space.deleteMany({ where: { id: spaceId } })
    await prisma.project.deleteMany({ where: { id: projectId } })
    await prisma.user.deleteMany({ where: { id: { in: [userId, tokenUserId] } } })
    await moduleRef.close()
  })

  it('supprime les notifications lues depuis plus de 90 jours et garde les autres', async () => {
    await notification(ago(91))
    await notification(ago(89))
    await notification(null)

    const result = await runner.runJob('notifications.prune-read', NOW)

    expect(result).toEqual({ name: 'notifications.prune-read', status: 'ok', count: 1 })
    expect(await prisma.notification.count({ where: { issueId } })).toBe(2)
  })

  it('supprime les lignes d idempotence de plus de 24 heures', async () => {
    const row = (key: string, createdAt: Date) =>
      prisma.apiIdempotency.create({ data: { tokenId, key, requestHash: 'h', createdAt } })
    await row('vieille', new Date(NOW.getTime() - 25 * 60 * 60 * 1000))
    await row('recente', new Date(NOW.getTime() - 23 * 60 * 60 * 1000))

    const result = await runner.runJob('api.prune-idempotency', NOW)

    expect(result).toMatchObject({ status: 'ok', count: 1 })
    expect(
      (await prisma.apiIdempotency.findMany({ where: { tokenId } })).map((r) => r.key),
    ).toEqual(['recente'])
  })

  it('purge les pages archivées depuis plus de 30 jours, sous-arbre et fichiers compris', async () => {
    const root = await page('racine', ago(31))
    const child = await page('enfant', ago(31), root.id)
    const fresh = await page('récente', ago(10))
    const live = await page('vivante', null)
    const oldKey = await saveFile()
    const childKey = await saveFile()
    const freshKey = await saveFile()
    await attach(root.id, oldKey)
    await attach(child.id, childKey)
    await attach(fresh.id, freshKey)

    const result = await runner.runJob('pages.purge-archived', NOW)

    expect(result).toMatchObject({ status: 'ok', count: 2 })
    expect((await prisma.page.findMany({ where: { spaceId } })).map((p) => p.id).sort()).toEqual(
      [fresh.id, live.id].sort(),
    )
    expect(await exists(oldKey)).toBe(false)
    expect(await exists(childKey)).toBe(false)
    expect(await exists(freshKey)).toBe(true)
    await storage.remove(freshKey)
  })

  it('traite par lots bornés : un lot ne dépasse pas sa taille et un passage en enchaîne plusieurs', async () => {
    for (let index = 0; index < 5; index += 1) {
      await notification(ago(100))
    }
    const purge = moduleRef.get(MaintenancePurgeRepo)

    expect(await purge.deleteReadNotifications(ago(90), 2)).toBe(2)
    expect(await prisma.notification.count({ where: { issueId } })).toBe(3)
    expect(await runner.runJob('notifications.prune-read', NOW)).toMatchObject({ count: 3 })
  })

  it('enregistre le résultat de chaque passage, et la date du dernier succès', async () => {
    await runner.register()
    expect((await prisma.maintenanceJobRun.findMany()).map((row) => row.job).sort()).toEqual(
      runner.jobNames.sort(),
    )

    await runner.runJob('api.prune-idempotency', NOW)
    const row = await prisma.maintenanceJobRun.findUniqueOrThrow({
      where: { job: 'api.prune-idempotency' },
    })

    expect(row).toMatchObject({ lastOk: true, lastCode: null, failures: 0, everySeconds: 3600 })
    expect(row.lastSuccessAt).not.toBeNull()
  })

  it('journalise un échec par un code court, réessaie au prochain passage et ne montre aucun message', async () => {
    const purge = moduleRef.get(MaintenancePurgeRepo)
    vi.spyOn(purge, 'deleteIdempotency').mockRejectedValue(
      new Error('secret-interne password=hunter2'),
    )

    const failed = await runner.runJob('api.prune-idempotency', NOW)
    const row = await prisma.maintenanceJobRun.findUniqueOrThrow({
      where: { job: 'api.prune-idempotency' },
    })

    expect(failed).toEqual({ name: 'api.prune-idempotency', status: 'failed', code: 'internal' })
    expect(row).toMatchObject({
      lastOk: false,
      lastCode: 'internal',
      failures: 1,
      lastSuccessAt: null,
    })
    expect(JSON.stringify(row)).not.toContain('hunter2')

    // Trop tôt : pas de nouvel essai ; après le délai de reprise : nouvel essai, qui réussit.
    const soon = new Date(row.lastFinishedAt!.getTime() + RETRY_AFTER_MS - 1000)
    expect(await runner.runJob('api.prune-idempotency', soon, false)).toMatchObject({
      status: 'not_due',
    })
    vi.restoreAllMocks()
    const later = new Date(row.lastFinishedAt!.getTime() + RETRY_AFTER_MS + 1000)
    expect(await runner.runJob('api.prune-idempotency', later, false)).toMatchObject({
      status: 'ok',
    })
    expect(
      (
        await prisma.maintenanceJobRun.findUniqueOrThrow({
          where: { job: 'api.prune-idempotency' },
        })
      ).failures,
    ).toBe(0)
  })

  it('n échoit qu après sa période', async () => {
    await runner.runJob('notifications.prune-read', NOW)
    const results = await runner.runDue(new Date())

    expect(results.find((r) => r.name === 'notifications.prune-read')).toMatchObject({
      status: 'not_due',
    })
  })

  it('un verrou empêche deux processus de lancer la même tâche en même temps', async () => {
    const purge = moduleRef.get(MaintenancePurgeRepo)
    let release: () => void = () => undefined
    const gate = new Promise<number>((resolve) => {
      release = () => resolve(0)
    })
    vi.spyOn(purge, 'deleteIdempotency').mockReturnValue(gate)

    const first = runner.runJob('api.prune-idempotency', NOW)
    await vi.waitFor(async () => {
      expect(await valkey.client.exists('jalon:maintenance:api.prune-idempotency')).toBe(1)
    })
    const second = await runner.runJob('api.prune-idempotency', NOW)
    release()
    await first

    expect(second).toEqual({ name: 'api.prune-idempotency', status: 'locked' })
    expect(await valkey.client.exists('jalon:maintenance:api.prune-idempotency')).toBe(0)
  })

  it('le planificateur ne démarre aucun minuteur en test', async () => {
    const scheduler = new MaintenanceScheduler(runner, moduleRef.get<Env>(APP_CONFIG))

    await scheduler.onApplicationBootstrap()
    await scheduler.onApplicationShutdown()

    expect((scheduler as unknown as { timer: unknown }).timer).toBeNull()
    expect(await prisma.maintenanceJobRun.count()).toBe(0)
  })

  it('la commande lance une tâche, ou toutes, et refuse un nom inconnu', async () => {
    const lines: string[] = []
    const print = (line: string): void => void lines.push(line)

    expect(
      await maintenanceRun(moduleRef, parseMaintenanceArgs(['api.prune-idempotency']), print),
    ).toBe(0)
    expect(lines[0]).toContain('api.prune-idempotency : terminée')
    lines.length = 0
    expect(await maintenanceRun(moduleRef, parseMaintenanceArgs([]), print)).toBe(0)
    expect(lines).toHaveLength(runner.jobNames.length)
    lines.length = 0
    expect(await maintenanceRun(moduleRef, parseMaintenanceArgs(['inconnue']), print)).toBe(2)
    expect(lines[0]).toContain('Tâche inconnue')
  })
})
