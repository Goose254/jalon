import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { DAILY, recurrenceKit } from '../support/recurrences.js'
import type { RecurrenceKit } from '../support/recurrences.js'
import { purgeTickets } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@recurrence-guards.example.test'
const KEYS = ['RCG']
const DUE = '2026-03-02T09:00:00.000Z'
const NOW = '2026-03-02T09:00:30.000Z'
/** Le tour du planificateur de chaque jour suivant. */
const day = (number: number): string => `2026-03-${String(number).padStart(2, '0')}T09:00:30.000Z`

describe('tickets récurrents : gardes et état à corriger', () => {
  let context: AccountsContext
  let kit: RecurrenceKit

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    kit = await recurrenceKit(context, SUFFIX, 'RCG')
  }
  const view = async (id: string) =>
    (await send(context, kit.kit.world.admin, 'get', kit.path(`/${id}`))).body as {
      problems: string[]
      enabled: boolean
      pausedAt: string | null
    }

  it("attend que le ticket précédent soit terminé, et note ce qu'elle passe", async () => {
    await seed()
    const id = await kit.dueAt(DUE, { waitForPrevious: true })
    expect(await kit.run(day(2))).toBe(1)
    expect(await kit.run(day(3))).toBe(0)
    expect((await kit.runs(id))[0]).toMatchObject({ outcome: 'skipped', reason: 'previous_open' })

    // Un ticket créé à la demande n'est pas celui de l'occurrence précédente.
    await send(context, kit.kit.world.admin, 'post', kit.path(`/${id}/run`))
    const done = kit.kit.world.statuses['Terminé']
    await context.prisma.issue.updateMany({
      where: { projectId: kit.kit.world.projectId, number: 1 },
      data: { statusId: done },
    })
    expect(await kit.run(day(4))).toBe(1)

    await context.prisma.issue.deleteMany({
      where: { projectId: kit.kit.world.projectId, number: 3 },
    })
    expect(await kit.run(day(5))).toBe(1)
  })

  it.each<[string, Record<string, unknown>, () => Promise<unknown>]>([
    [
      'type_missing',
      {},
      () => context.prisma.issueType.delete({ where: { id: kit.kit.world.types.Bug } }),
    ],
    [
      'type_subtask',
      {},
      () =>
        context.prisma.issueType.update({
          where: { id: kit.kit.world.types.Bug },
          data: { isSubtask: true },
        }),
    ],
    [
      'required_field_missing',
      {},
      async () => {
        const created = await send(
          context,
          kit.kit.world.admin,
          'post',
          `${kit.kit.world.base}/fields`,
          { name: 'Impact', kind: 'text', required: true },
        )
        expect(created.status, JSON.stringify(created.body)).toBe(201)
      },
    ],
    [
      'member_unavailable',
      { assignee: 'member' },
      () => kit.kit.removeMember(kit.kit.world.member),
    ],
    [
      'member_unavailable',
      { assignee: 'member' },
      () =>
        context.prisma.user.update({
          where: { id: kit.kit.world.member.id },
          data: { status: 'deactivated' },
        }),
    ],
    [
      'no_lead',
      { assignee: 'lead' },
      () =>
        context.prisma.project.update({
          where: { id: kit.kit.world.projectId },
          data: { leadId: null },
        }),
    ],
    [
      'time_zone_invalid',
      {},
      () =>
        context.prisma.ticketRecurrence.updateMany({
          where: { projectId: kit.kit.world.projectId },
          data: { schedule: { ...DAILY, timeZone: 'Mars/Olympus' } },
        }),
    ],
  ])('note un échec %s et ne crée aucun ticket (%o)', async (reason, { assignee }, breakIt) => {
    await seed()
    const { world } = kit.kit
    const id = await kit.dueAt(DUE, {
      typeId: world.types.Bug,
      ...(assignee === 'member'
        ? { assignee: { to: 'user', userId: world.member.id } }
        : assignee === 'lead'
          ? { assignee: { to: 'lead' } }
          : {}),
    })
    expect((await view(id)).problems).toEqual([])
    await breakIt()

    expect((await view(id)).problems).toEqual([reason])
    expect(await kit.run(NOW)).toBe(0)
    expect(await kit.titles()).toEqual([])
    expect(await kit.runs(id)).toMatchObject([{ outcome: 'failed', reason, issue: null }])
    expect(await kit.row(id)).toMatchObject({
      failures: 1,
      enabled: true,
      nextRunAt: new Date('2026-03-03T09:00:00.000Z'),
    })
    expect(
      (await send(context, world.admin, 'put', kit.path(`/${id}/enabled`), { enabled: false }))
        .status,
    ).toBe(200)
    expect(
      (await send(context, world.admin, 'put', kit.path(`/${id}/enabled`), { enabled: true }))
        .status,
    ).toBe(200)
  })

  it('se met en pause après cinq échecs de suite, et repart de maintenant une fois rallumée', async () => {
    await seed()
    const { world } = kit.kit
    const id = await kit.dueAt(DUE, { assignee: { to: 'user', userId: world.member.id } })
    const setStatus = (status: 'active' | 'deactivated') =>
      context.prisma.user.update({ where: { id: world.member.id }, data: { status } })
    await setStatus('deactivated')
    for (const number of [2, 3, 4, 5]) {
      await kit.run(day(number))
    }
    // Un succès remet le compte à zéro.
    await setStatus('active')
    expect(await kit.run(day(6))).toBe(1)
    await setStatus('deactivated')
    for (const number of [7, 8, 9, 10]) {
      await kit.run(day(number))
    }
    expect(await view(id)).toMatchObject({ enabled: true, pausedAt: null })
    await kit.run(day(11))
    expect(await view(id)).toMatchObject({ enabled: false, pausedAt: day(11) })
    expect(
      await context.prisma.auditEvent.findMany({
        where: { action: 'recurrence.auto_pause', targetId: id },
      }),
    ).toMatchObject([{ actorId: null, data: { reason: 'member_unavailable' } }])
    await kit.run(day(12))
    expect(await kit.runs(id)).toHaveLength(10)

    await setStatus('active')
    await send(context, world.admin, 'put', kit.path(`/${id}/enabled`), { enabled: true })
    const row = await kit.row(id)
    expect(row).toMatchObject({ enabled: true, pausedAt: null, failures: 0 })
    expect(row.nextRunAt?.getTime()).toBeGreaterThan(Date.now())
  })

  it('ne crée rien pour une récurrence éteinte ni dans un projet archivé', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    const { projectId } = kit.kit.world
    await context.prisma.ticketRecurrence.update({ where: { id }, data: { enabled: false } })
    expect(await kit.run(NOW)).toBe(0)
    await context.prisma.ticketRecurrence.update({ where: { id }, data: { enabled: true } })
    await context.prisma.project.update({
      where: { id: projectId },
      data: { archivedAt: new Date() },
    })
    expect(await kit.run(NOW)).toBe(0)
    expect(await kit.runs(id)).toEqual([])
    expect(await kit.titles()).toEqual([])
  })

  it('les tâches de maintenance créent les tickets et gardent les cinquante dernières lignes du journal', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    const runner = context.app.get(MaintenanceRunner)
    await runner.runJob('recurrence.run')
    expect(await kit.titles()).toHaveLength(1)
    await context.prisma.ticketRecurrenceRun.deleteMany({ where: { recurrenceId: id } })
    await context.prisma.ticketRecurrenceRun.createMany({
      data: Array.from({ length: 60 }, (_, index) => ({
        recurrenceId: id,
        occurrence: new Date(Date.UTC(2026, 0, 1 + index)),
        outcome: 'missed',
        createdAt: new Date(Date.UTC(2026, 5, 1)),
      })),
    })
    await runner.runJob('recurrence.prune-runs')
    const kept = await context.prisma.ticketRecurrenceRun.findMany({
      where: { recurrenceId: id },
      orderBy: { occurrence: 'asc' },
    })
    expect(kept).toHaveLength(50)
    expect(kept[0]?.occurrence).toEqual(new Date(Date.UTC(2026, 0, 11)))
  })
})
