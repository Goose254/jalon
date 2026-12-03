import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { CycleRepo } from '../../src/reports/cycle.repo.js'
import { FlowRepo } from '../../src/reports/flow.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { ticket } from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { forgetReports, rewriteHistory } from '../support/reports.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@reportsflow.example.test'
const KEYS = ['RFL']

type FlowBody = {
  series: { key: string; name: string }[]
  days: { date: string; counts: number[]; total: number }[]
}

describe('rapports : flux cumulé et durée de traitement', () => {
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
  const status = (name: keyof TicketWorld['statuses']) => ({ id: world.statuses[name], name })
  const get = (path: string) => send(context, world.viewer, 'get', `${world.base}/reports${path}`)
  const created = (name: keyof TicketWorld['statuses'], when: string) => ({
    field: 'created',
    at: when,
    before: null,
    after: { title: 't', status: status(name) },
  })
  const place = (id: string, statusName: keyof TicketWorld['statuses'], createdAt: string) =>
    context.prisma.issue.update({
      where: { id },
      data: { statusId: world.statuses[statusName], createdAt: new Date(createdAt) },
    })

  it('flux cumulé : suit les identifiants de statut à travers un renommage, jour par jour', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RFL')
    const [t1, t2, t3] = [
      await ticket(context, world, { title: 'T1' }),
      await ticket(context, world, { title: 'T2' }),
      await ticket(context, world, { title: 'T3' }),
    ]
    await place(t1.id, 'Terminé', at('01', '08:00:00'))
    await place(t2.id, 'En cours', at('03'))
    await place(t3.id, 'À faire', at('01', '07:00:00'))
    await rewriteHistory(context, t1.id, [
      created('À faire', at('01', '08:00:00')),
      { field: 'status', at: at('03'), before: status('À faire'), after: status('En cours') },
      { field: 'status', at: at('05'), before: status('En cours'), after: status('Terminé') },
    ])
    await rewriteHistory(context, t2.id, [
      created('À faire', at('03')),
      { field: 'status', at: at('04'), before: status('À faire'), after: status('En cours') },
    ])
    await rewriteHistory(context, t3.id, [created('À faire', at('01', '07:00:00'))])
    const renamed = await send(
      context,
      world.admin,
      'patch',
      `${world.base}/workflow/statuses/${world.statuses['À faire']}`,
      { name: 'Backlog' },
    )
    expect(renamed.status).toBe(200)
    await forgetReports(context)

    const byStatus = await get('/cumulative-flow?from=2026-11-02&to=2026-11-05&group=status')
    const byCategory = await get('/cumulative-flow?from=2026-11-02&to=2026-11-05')

    expect(byStatus.status).toBe(200)
    expect((byStatus.body as FlowBody).series.map((entry) => entry.name)).toEqual([
      'Backlog',
      'En cours',
      'Examiner',
      'Terminé',
    ])
    expect(
      (byStatus.body as FlowBody).days.map((day) => [day.date, ...day.counts, day.total]),
    ).toEqual([
      ['2026-11-02', 2, 0, 0, 0, 2],
      ['2026-11-03', 2, 1, 0, 0, 3],
      ['2026-11-04', 1, 2, 0, 0, 3],
      ['2026-11-05', 1, 1, 0, 1, 3],
    ])
    expect((byCategory.body as FlowBody).days.map((day) => day.counts)).toEqual([
      [2, 0, 0],
      [2, 1, 0],
      [1, 2, 0],
      [1, 1, 1],
    ])
  })

  it('durée de traitement : un ticket rouvert garde son premier départ ; sans départ, ou hors période, il ne compte pas', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RFL')
    const [reopened, direct, early, notDone] = [
      await ticket(context, world, { title: 'Rouvert' }),
      await ticket(context, world, { title: 'Direct' }),
      await ticket(context, world, { title: 'Ancien' }),
      await ticket(context, world, { title: 'En cours' }),
    ]
    await place(reopened.id, 'Terminé', at('01'))
    await place(direct.id, 'Terminé', at('01'))
    await place(early.id, 'Terminé', at('01'))
    await place(notDone.id, 'En cours', at('01'))
    await rewriteHistory(context, reopened.id, [
      created('À faire', at('01')),
      {
        field: 'status',
        at: at('02', '12:00:00'),
        before: status('À faire'),
        after: status('En cours'),
      },
      {
        field: 'status',
        at: at('03', '12:00:00'),
        before: status('En cours'),
        after: status('Terminé'),
      },
      {
        field: 'status',
        at: at('05', '12:00:00'),
        before: status('Terminé'),
        after: status('En cours'),
      },
      {
        field: 'status',
        at: at('07', '00:00:00'),
        before: status('En cours'),
        after: status('Terminé'),
      },
    ])
    await rewriteHistory(context, direct.id, [
      created('À faire', at('01')),
      { field: 'status', at: at('04'), before: status('À faire'), after: status('Terminé') },
    ])
    await rewriteHistory(context, early.id, [
      { ...created('À faire', '2026-09-01T10:00:00.000Z') },
      {
        field: 'status',
        at: '2026-09-02T10:00:00.000Z',
        before: status('À faire'),
        after: status('En cours'),
      },
      {
        field: 'status',
        at: '2026-09-04T10:00:00.000Z',
        before: status('En cours'),
        after: status('Terminé'),
      },
    ])
    await rewriteHistory(context, notDone.id, [
      created('À faire', at('01')),
      { field: 'status', at: at('02'), before: status('À faire'), after: status('En cours') },
    ])
    await forgetReports(context)

    const response = await get('/cycle-time?from=2026-11-01&to=2026-11-30')

    expect(response.status).toBe(200)
    // Du 2 à midi au 7 à minuit : 4,5 jours, malgré la première fin le 3.
    expect(response.body.points).toEqual([
      expect.objectContaining({ key: `RFL-${reopened.number}`, days: 4.5 }),
    ])
    expect(response.body.stats).toEqual({ count: 1, median: 4.5, p85: 4.5, min: 4.5, max: 4.5 })
    expect(response.body.withoutStart).toBe(1)
    expect(response.body.truncated).toBe(false)
  })

  it('refuse les périodes inversées ou trop longues, et les paramètres inconnus', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RFL')

    expect((await get('/cumulative-flow?from=2026-11-05&to=2026-11-01')).status).toBe(400)
    expect((await get('/cumulative-flow?from=2025-01-01&to=2026-11-01')).status).toBe(400)
    expect((await get('/cycle-time?from=2025-01-01&to=2026-11-01')).status).toBe(400)
    expect((await get('/cycle-time?from=pas-une-date')).status).toBe(400)
    expect((await get('/cumulative-flow?group=autre')).status).toBe(400)
    expect((await get('/burndown?metric=heures')).status).toBe(400)
    expect((await get('/velocity?surprise=1')).status).toBe(400)
  })

  it('liste ce que le projet peut mesurer, et garde un rapport quelques secondes sans suivre les écritures', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RFL')
    const empty = await get('')
    await ticket(context, world, { title: 'Un' })
    const cachedEmpty = await get('')
    await forgetReports(context)
    const filled = await get('')

    expect(empty.body).toEqual({ available: false, sprints: [], versions: [], hasIssues: false })
    expect(cachedEmpty.body.hasIssues).toBe(false)
    expect(filled.body).toMatchObject({ available: true, hasIssues: true })
  })

  it('lit un rapport avec le même nombre de requêtes quel que soit le nombre de tickets', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RFL')
    const { client, count } = countingClient(context)
    const flow = new FlowRepo(client)
    const cycle = new CycleRepo(client)
    const run = async (): Promise<void> => {
      await flow.report(
        world.projectId,
        { group: 'status', from: '2026-11-01', to: '2026-11-30' },
        '2026-11-30',
        'Europe/Paris',
      )
      await cycle.report(
        world.projectId,
        'RFL',
        { from: '2026-11-01', to: '2026-11-30' },
        '2026-11-30',
        'Europe/Paris',
      )
    }
    for (let i = 0; i < 3; i += 1) {
      await ticket(context, world, { title: `P${i}` })
    }
    await run()
    const small = count()
    for (let i = 0; i < 25; i += 1) {
      await ticket(context, world, { title: `G${i}` })
    }

    const before = count()
    await run()

    expect(count() - before).toBe(small)
  })
})
