import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, sprint, ticket } from '../support/planning.js'
import type { Ticket } from '../support/planning.js'
import { forgetReports, rewriteHistory } from '../support/reports.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@reportsburn.example.test'
const KEYS = ['RBD']

type Day = {
  date: string
  scope: number | null
  done: number | null
  remaining: number | null
  ideal: number | null
}

describe("rapports : burndown, vélocité et avancement d'une version", () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await purgeTickets(context, SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const at = (day: string, time = '10:00:00'): string => `2026-11-${day}T${time}.000Z`
  const base = (): string => `${world.base}/reports`
  const get = (path: string) => send(context, world.viewer, 'get', `${base()}${path}`)
  const status = (name: keyof TicketWorld['statuses']) => ({
    id: world.statuses[name],
    name,
  })

  /**
   * Sprint du 2 au 6 novembre 2026 : A (5 points), B (3), C (2) et E (1) au départ ; C sort le 3 et l'estimation de E
   * passe à 3 ; D (8, puis 5 le 5) entre le 4 ; A est terminé le 4, E le 5 puis rouvert le 6, B le 6.
   * Les photos de départ et de fin viennent de l'API ; les dates de l'historique sont écrites à la main.
   */
  const seedSprint = async (): Promise<{ sprintId: string; ids: Record<string, string> }> => {
    world = await seedTicketWorld(context, SUFFIX, 'RBD')
    await enableSprints(context, world)
    const planned = await sprint(context, world, 'Sprint 1')
    const make = (title: string, points: number) =>
      ticket(context, world, { title, points, sprintId: planned.id })
    const [a, b, c, e] = [
      await make('A', 5),
      await make('B', 3),
      await make('C', 2),
      await make('E', 1),
    ] as [Ticket, Ticket, Ticket, Ticket]
    const started = await send(
      context,
      world.lead,
      'post',
      `${world.base}/sprints/${planned.id}/start`,
      {
        startDate: '2026-11-02',
        endDate: '2026-11-06',
      },
    )
    expect(started.status).toBe(200)
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/issues/remove`, {
      issueIds: [c.id],
    })
    const d = await ticket(context, world, { title: 'D', points: 8 })
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/issues`, {
      issueIds: [d.id],
    })
    // L'état à la clôture : A et B terminés, D et E non ; la photo de fin le garde.
    await context.prisma.issue.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { statusId: world.statuses['Terminé'] },
    })
    const completed = await send(
      context,
      world.lead,
      'post',
      `${world.base}/sprints/${planned.id}/complete`,
      {
        moveTo: 'backlog',
      },
    )
    expect(completed.status).toBe(200)

    const prisma = context.prisma
    await prisma.sprint.update({
      where: { id: planned.id },
      data: {
        startedAt: new Date(at('02', '09:00:00')),
        completedAt: new Date(at('06', '17:00:00')),
      },
    })
    const set = (id: string, points: number, statusId: string, sprintId: string | null) =>
      prisma.issue.update({ where: { id }, data: { points, statusId, sprintId } })
    await set(a.id, 5, world.statuses['Terminé'], planned.id)
    await set(b.id, 3, world.statuses['Terminé'], planned.id)
    await set(c.id, 2, world.statuses['À faire'], null)
    await set(d.id, 5, world.statuses['En cours'], null)
    await set(e.id, 3, world.statuses['En cours'], null)
    const sprintRef = { id: planned.id, name: 'Sprint 1' }
    const planning = (
      _id: string,
    ): { field: string; at: string; before: null; after: typeof sprintRef } => ({
      field: 'sprint',
      at: at('01'),
      before: null,
      after: sprintRef,
    })
    await rewriteHistory(context, a.id, [
      planning(a.id),
      { field: 'status', at: at('04'), before: status('À faire'), after: status('Terminé') },
    ])
    await rewriteHistory(context, b.id, [
      planning(b.id),
      { field: 'status', at: at('06'), before: status('En cours'), after: status('Terminé') },
    ])
    await rewriteHistory(context, c.id, [
      planning(c.id),
      { field: 'sprint', at: at('03'), before: sprintRef, after: null },
    ])
    await rewriteHistory(context, d.id, [
      { field: 'sprint', at: at('04'), before: null, after: sprintRef },
      { field: 'points', at: at('05'), before: 8, after: 5 },
      // Report de clôture : n'est pas une sortie de portée.
      { field: 'sprint', at: at('06', '16:59:50'), before: sprintRef, after: null },
    ])
    await rewriteHistory(context, e.id, [
      planning(e.id),
      { field: 'points', at: at('03'), before: 1, after: 3 },
      { field: 'status', at: at('05'), before: status('En cours'), after: status('Terminé') },
      {
        field: 'status',
        at: at('06', '15:00:00'),
        before: status('Terminé'),
        after: status('En cours'),
      },
      { field: 'sprint', at: at('06', '16:59:50'), before: sprintRef, after: null },
    ])
    await forgetReports(context)

    return { sprintId: planned.id, ids: { a: a.id, b: b.id, c: c.id, d: d.id, e: e.id } }
  }

  it('burndown en points : portée, terminé, reste et droite idéale jour par jour, changements de portée marqués', async () => {
    const { sprintId } = await seedSprint()

    const response = await get(`/burndown?sprintId=${sprintId}`)

    expect(response.status).toBe(200)
    expect(response.body.committed).toBe(11)
    expect(
      (response.body.days as Day[]).map((day) => [
        day.date,
        day.scope,
        day.done,
        day.remaining,
        day.ideal,
      ]),
    ).toEqual([
      ['2026-11-02', 11, 0, 11, 11],
      ['2026-11-03', 11, 0, 11, 8.3],
      ['2026-11-04', 19, 5, 14, 5.5],
      ['2026-11-05', 16, 8, 8, 2.8],
      ['2026-11-06', 16, 8, 8, 0],
    ])
    expect(response.body.changes).toEqual([
      { date: '2026-11-03', added: 0, removed: 1, addedWeight: 0, removedWeight: 2, estimate: 2 },
      { date: '2026-11-04', added: 1, removed: 0, addedWeight: 8, removedWeight: 0, estimate: 0 },
      { date: '2026-11-05', added: 0, removed: 0, addedWeight: 0, removedWeight: 0, estimate: -3 },
    ])
  })

  it('burndown en nombre de tickets ; le sprint actif est celui par défaut ; un sprint non démarré est refusé', async () => {
    const { sprintId } = await seedSprint()

    const tickets = await get(`/burndown?sprintId=${sprintId}&metric=issues`)
    const planned = await sprint(context, world, 'Sprint 2')
    const notStarted = await get(`/burndown?sprintId=${planned.id}`)
    const noActive = await get('/burndown')

    expect(tickets.body.committed).toBe(4)
    expect((tickets.body.days as Day[]).map((day) => [day.scope, day.done, day.remaining])).toEqual(
      [
        [4, 0, 4],
        [3, 0, 3],
        [4, 1, 3],
        [4, 2, 2],
        [4, 2, 2],
      ],
    )
    expect(notStarted.status).toBe(409)
    expect(notStarted.body.reason).toBe('sprint_not_started')
    expect(noActive.status).toBe(404)
  })

  it('vélocité : engagé et terminé des derniers sprints clos, avec la moyenne', async () => {
    await seedSprint()
    const second = await sprint(context, world, 'Sprint 2')
    const x = await ticket(context, world, { title: 'X', points: 8, sprintId: second.id })
    await ticket(context, world, { title: 'Y', points: 2, sprintId: second.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${second.id}/start`, {
      startDate: '2026-11-09',
      endDate: '2026-11-13',
    })
    await context.prisma.issue.update({
      where: { id: x.id },
      data: { statusId: world.statuses['Terminé'] },
    })
    await send(context, world.lead, 'post', `${world.base}/sprints/${second.id}/complete`, {
      moveTo: 'backlog',
    })
    await context.prisma.sprint.update({
      where: { id: second.id },
      data: { completedAt: new Date(at('13', '17:00:00')) },
    })
    await forgetReports(context)

    const response = await get('/velocity')

    // Sprint 1 : engagé 11 (A5 B3 C2 E1), terminé A5 + B3 = 8 mais E est rouvert et D est à faire : terminé = A + B.
    expect(response.status).toBe(200)
    expect(response.body.sprints.map((entry: { name: string }) => entry.name)).toEqual([
      'Sprint 1',
      'Sprint 2',
    ])
    expect(response.body.sprints[0]).toMatchObject({
      committed: { issues: 4, points: 11 },
      completed: { issues: 2, points: 8 },
    })
    expect(response.body.sprints[1]).toMatchObject({
      committed: { issues: 2, points: 10 },
      completed: { issues: 1, points: 8 },
    })
    expect(response.body.average).toEqual({ committedPoints: 10.5, completedPoints: 8 })
    expect((await get('/velocity?limit=1')).body.sprints).toHaveLength(1)
    expect((await get('/velocity?limit=21')).status).toBe(400)
  })

  it("avancement d'une version : entrées, sorties, terminé et reste, avec la liste de ce qui reste", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RBD')
    const created = await send(context, world.lead, 'post', `${world.base}/versions`, {
      name: '1.0',
      startDate: '2026-11-02',
    })
    const versionId = created.body.id as string
    const ref = { id: versionId, name: '1.0' }
    const [p, q, r] = [
      await ticket(context, world, { title: 'P', points: 5, fixVersionId: versionId }),
      await ticket(context, world, { title: 'Q', points: 3, fixVersionId: versionId }),
      await ticket(context, world, { title: 'R', points: 2, fixVersionId: versionId }),
    ] as [Ticket, Ticket, Ticket]
    await context.prisma.issue.update({
      where: { id: p.id },
      data: { statusId: world.statuses['Terminé'] },
    })
    await context.prisma.issue.update({ where: { id: r.id }, data: { fixVersionId: null } })
    await rewriteHistory(context, p.id, [
      { field: 'fixVersion', at: at('02'), before: null, after: ref },
      { field: 'status', at: at('04'), before: status('En cours'), after: status('Terminé') },
    ])
    await rewriteHistory(context, q.id, [
      { field: 'fixVersion', at: at('03'), before: null, after: ref },
    ])
    await rewriteHistory(context, r.id, [
      { field: 'fixVersion', at: at('02'), before: null, after: ref },
      { field: 'fixVersion', at: at('05'), before: ref, after: null },
    ])
    await context.prisma.version.update({
      where: { id: versionId },
      data: { state: 'released', releasedAt: new Date(at('05', '18:00:00')) },
    })
    await forgetReports(context)

    const response = await get(`/versions/${versionId}`)

    expect(response.status).toBe(200)
    expect(
      (response.body.days as Day[]).map((day) => [day.date, day.scope, day.done, day.remaining]),
    ).toEqual([
      ['2026-11-02', 7, 0, 7],
      ['2026-11-03', 10, 0, 10],
      ['2026-11-04', 10, 5, 5],
      ['2026-11-05', 8, 5, 3],
    ])
    expect(response.body.remainingTotal).toBe(1)
    expect(response.body.remaining).toEqual([
      expect.objectContaining({ title: 'Q', points: 3, status: 'À faire' }),
    ])
    expect((await get(`/versions/${'00000000-0000-7000-8000-000000000009'}`)).status).toBe(404)
  })
})
