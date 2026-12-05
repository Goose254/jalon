import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { OutboxWriter } from '../../src/outbox/outbox-writer.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { finish, readTicket, ticket } from '../support/planning.js'
import type { Ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@archive-outbox.example.test'
const KEYS = ['ARO']
const DAY_MS = 86_400_000

describe("archivage des tickets : l'événement dans la transaction du changement", () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARO')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await context.prisma.domainEventOutbox.deleteMany({ where: { projectId: world.projectId } })
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const path = (number: number, action: 'archive' | 'restore') =>
    `${world.base}/issues/${number}/${action}`
  const done = async (title: string): Promise<Ticket> => {
    const made = await ticket(context, world, { title })
    await finish(context, world, made.number)

    return readTicket(context, world, made.number)
  }
  /** Repart d'une outbox vide pour le projet : la création et le passage à terminé y ont écrit leurs lignes. */
  const clearOutbox = () =>
    context.prisma.domainEventOutbox.deleteMany({ where: { projectId: world.projectId } })
  const outbox = async () =>
    (
      await context.prisma.domainEventOutbox.findMany({
        where: { projectId: world.projectId },
        orderBy: { seq: 'asc' },
      })
    ).map((row) => ({
      name: row.name,
      actorId: row.actorId,
      issueId: (row.payload as { issue: { id: string } }).issue.id,
      changedFields: (row.payload as { changedFields: string[] }).changedFields,
    }))
  const updated = (issueId: string) => ({
    name: 'issue.updated',
    actorId: world.lead.id,
    issueId,
    changedFields: ['archived'],
  })
  /** Fait échouer l'écriture de l'outbox après la ligne : la transaction qui la porte est annulée. */
  const breakOutbox = () => {
    const writer = context.app.get(OutboxWriter)
    const original = writer.write.bind(writer)

    return vi.spyOn(writer, 'write').mockImplementation(async (tx, event) => {
      await original(tx, event)
      throw new Error('outbox')
    })
  }
  const archivedAt = async (id: string): Promise<Date | null> =>
    (await context.prisma.issue.findUniqueOrThrow({ where: { id }, select: { archivedAt: true } }))
      .archivedAt

  it('archiver puis restaurer à la main écrit une ligne issue.updated sur le champ archived à chaque fois', async () => {
    const finished = await done('Fini')
    await clearOutbox()

    expect(
      (await send(context, world.lead, 'post', path(finished.number, 'archive'), {})).status,
    ).toBe(200)
    expect(await outbox()).toEqual([updated(finished.id)])
    expect(
      (await send(context, world.lead, 'post', path(finished.number, 'restore'), {})).status,
    ).toBe(200)

    expect(await outbox()).toEqual([updated(finished.id), updated(finished.id)])
  })

  it('archiver et restaurer en lot écrit une ligne par ticket', async () => {
    const first = await done('Un')
    const second = await done('Deux')
    await clearOutbox()
    const bulk = (kind: 'archive' | 'restore') =>
      send(context, world.lead, 'post', `${world.base}/issues/bulk`, {
        ids: [first.id, second.id],
        action: { kind },
      })

    expect((await bulk('archive')).body.summary).toEqual({ done: 2, skipped: 0, failed: 0 })
    expect(await outbox()).toEqual([updated(first.id), updated(second.id)])
    expect((await bulk('restore')).body.summary).toEqual({ done: 2, skipped: 0, failed: 0 })

    expect(await outbox()).toHaveLength(4)
  })

  it("une écriture de l'outbox qui échoue annule l'archivage : ni ticket archivé, ni historique, ni ligne", async () => {
    const finished = await done('Fini')
    await clearOutbox()
    const changes = await context.prisma.issueChange.count({ where: { issueId: finished.id } })
    breakOutbox()

    const response = await send(context, world.lead, 'post', path(finished.number, 'archive'), {})

    expect(response.status).toBe(500)
    expect(await archivedAt(finished.id)).toBeNull()
    expect(await context.prisma.issueChange.count({ where: { issueId: finished.id } })).toBe(
      changes,
    )
    expect(await outbox()).toEqual([])
  })

  it("une écriture de l'outbox qui échoue annule la restauration : le ticket reste archivé", async () => {
    const finished = await done('Fini')
    await send(context, world.lead, 'post', path(finished.number, 'archive'), {})
    await clearOutbox()
    breakOutbox()

    const response = await send(context, world.lead, 'post', path(finished.number, 'restore'), {})

    expect(response.status).toBe(500)
    expect(await archivedAt(finished.id)).not.toBeNull()
    expect(await outbox()).toEqual([])
  })

  it("l'archivage des terminés et la tâche quotidienne n'écrivent aucun événement par ticket", async () => {
    await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, { days: 7 })
    const olds = [await done('Ancien 1'), await done('Ancien 2')]
    for (const old of olds) {
      const at = new Date(Date.now() - 10 * DAY_MS)
      await context.prisma.issueChange.updateMany({
        where: { issueId: old.id, field: 'status' },
        data: { createdAt: at },
      })
      await context.prisma.issue.update({
        where: { id: old.id },
        data: { createdAt: new Date(at.getTime() - DAY_MS) },
      })
    }
    await clearOutbox()

    const run = await send(context, world.lead, 'post', `${world.base}/issues/bulk/archive-done`, {
      statusId: world.statuses['Terminé'],
    })
    expect(run.body).toEqual({ archived: 2 })
    for (const old of olds) {
      await send(context, world.lead, 'post', path(old.number, 'restore'), {})
    }
    await clearOutbox()
    await context.app.get(MaintenanceRunner, { strict: false }).runJob('issues.auto-archive')

    expect(await archivedAt(olds[0]?.id as string)).not.toBeNull()
    expect(await outbox()).toEqual([])
  })
})
