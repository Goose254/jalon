import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { BacklogRepo } from '../../src/planning/backlog/backlog.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import {
  DAY_1,
  DAY_2,
  enableSprints,
  finish,
  readTicket,
  sprint,
  ticket,
} from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@backlog.example.test'
const KEYS = ['BKL']

type Group = {
  id: string | null
  kind: string
  sprint: { name: string } | null
  issues: { number: number }[]
  total: number
  points: number
  nextCursor: string | null
}

describe('planification : backlog', () => {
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

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'BKL')
  }
  const backlog = (query = '', who = world.viewer) =>
    send(context, who, 'get', `${world.base}/backlog${query === '' ? '' : `?${query}`}`)
  const numbers = (group: Group | undefined): number[] =>
    (group?.issues ?? []).map((issue) => issue.number)

  it('sans sprints : un seul groupe, les tickets non terminés hors epics dans l ordre du rang, avec le total des points', async () => {
    await seed()
    const a = await ticket(context, world, { title: 'A', points: 2 })
    const b = await ticket(context, world, { title: 'B', points: 3.5 })
    const done = await ticket(context, world, { title: 'Fini', points: 8 })
    await ticket(context, world, { title: 'Epic', typeId: world.types.Epic })
    await finish(context, world, done.number)
    await send(context, world.lead, 'post', `${world.base}/issues/rank`, {
      issueId: b.id,
      version: 1,
      at: 'top',
    })

    const response = await backlog()

    expect(response.status).toBe(200)
    expect(response.body.sprintsEnabled).toBe(false)
    expect(response.body.groups).toHaveLength(1)
    expect(response.body.groups[0]).toMatchObject({
      id: null,
      kind: 'backlog',
      sprint: null,
      total: 2,
      points: 5.5,
      nextCursor: null,
    })
    expect(numbers(response.body.groups[0])).toEqual([b.number, a.number])
  })

  it("avec les sprints : l'actif, les planifiés dans leur ordre, puis le backlog, chacun avec ses totaux", async () => {
    await seed()
    await enableSprints(context, world)
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    const three = await sprint(context, world, 'Trois')
    await send(context, world.lead, 'put', `${world.base}/sprints/order`, {
      ids: [three.id, one.id, two.id],
    })
    const inOne = await ticket(context, world, { title: 'Dans un', points: 4, sprintId: one.id })
    const inTwo = await ticket(context, world, { title: 'Dans deux', points: 1, sprintId: two.id })
    const inThree = await ticket(context, world, { title: 'Dans trois', sprintId: three.id })
    const loose = await ticket(context, world, { title: 'Libre', points: 2 })
    await send(context, world.lead, 'post', `${world.base}/sprints/${two.id}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })

    const groups: Group[] = (await backlog()).body.groups

    expect(groups.map((group) => group.sprint?.name ?? 'backlog')).toEqual([
      'Deux',
      'Trois',
      'Un',
      'backlog',
    ])
    expect(groups.map((group) => [group.total, group.points])).toEqual([
      [1, 1],
      [1, 0],
      [1, 4],
      [1, 2],
    ])
    expect(groups.map((group) => numbers(group))).toEqual([
      [inTwo.number],
      [inThree.number],
      [inOne.number],
      [loose.number],
    ])
  })

  it('un ticket non terminé resté dans un sprint clos compte dans le backlog', async () => {
    await seed()
    await enableSprints(context, world)
    const one = await sprint(context, world, 'Un')
    const a = await ticket(context, world, { title: 'A', sprintId: one.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${one.id}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })
    await finish(context, world, a.number)
    await send(context, world.lead, 'post', `${world.base}/sprints/${one.id}/complete`, {})
    const transitions = (
      await send(context, world.admin, 'get', `${world.base}/issues/${a.number}/transitions`)
    ).body.transitions
    await send(context, world.admin, 'post', `${world.base}/issues/${a.number}/transitions`, {
      transitionId: transitions.find(
        (entry: { toStatus: { name: string } }) => entry.toStatus.name === 'En cours',
      ).id,
      version: (await readTicket(context, world, a.number)).version,
    })

    const groups: Group[] = (await backlog()).body.groups

    expect(groups).toHaveLength(1)
    expect(numbers(groups[0])).toEqual([a.number])
  })

  it('pagine chaque groupe : une page par groupe, puis la suite par curseur', async () => {
    await seed()
    await enableSprints(context, world)
    const one = await sprint(context, world, 'Un')
    const made = []
    for (let i = 0; i < 5; i += 1) {
      made.push(await ticket(context, world, { title: `L${i}`, points: 1 }))
    }
    await ticket(context, world, { title: 'S1', sprintId: one.id })

    const first: Group[] = (await backlog('limit=2')).body.groups
    const page2 = (await backlog(`group=backlog&limit=2&cursor=${first[1]?.nextCursor}`)).body
      .groups as Group[]
    const page3 = (await backlog(`group=backlog&limit=2&cursor=${page2[0]?.nextCursor}`)).body
      .groups as Group[]

    expect(
      first.map((group) => [numbers(group).length, group.total, group.nextCursor === null]),
    ).toEqual([
      [1, 1, true],
      [2, 5, false],
    ])
    expect([
      page2.length,
      numbers(page2[0]),
      page2[0]?.total,
      page3.length,
      numbers(page3[0]),
      page3[0]?.nextCursor,
    ]).toEqual([1, [made[2]?.number, made[3]?.number], 5, 1, [made[4]?.number], null])
  })

  it('refuse un groupe inconnu ou clos (404), un curseur sans groupe ou invalide (400)', async () => {
    await seed()
    await enableSprints(context, world)
    const one = await sprint(context, world, 'Un')
    await send(context, world.lead, 'post', `${world.base}/sprints/${one.id}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })
    await send(context, world.lead, 'post', `${world.base}/sprints/${one.id}/complete`, {})

    const closed = await backlog(`group=${one.id}`)
    const unknown = await backlog('group=00000000-0000-7000-8000-000000000009')
    const orphan = await backlog('cursor=abc')
    const garbage = await backlog('group=backlog&cursor=abc')
    const range = await backlog('limit=500')

    expect([closed.status, unknown.status, orphan.status, garbage.status, range.status]).toEqual([
      404, 404, 400, 400, 400,
    ])
  })

  it('lit le backlog avec le même nombre de requêtes quel que soit le nombre de tickets et de sprints', async () => {
    await seed()
    await enableSprints(context, world)
    const { client, count } = countingClient(context)
    const repo = new BacklogRepo(client)
    const first = await sprint(context, world, 'S0')
    await ticket(context, world, { title: 'P', sprintId: first.id })
    await repo.read(world.projectId, { limit: 100 })
    const small = count()
    for (let i = 1; i < 5; i += 1) {
      const planned = await sprint(context, world, `S${i}`)
      for (let j = 0; j < 4; j += 1) {
        await ticket(context, world, { title: `T${i}${j}`, sprintId: planned.id, points: j })
      }
    }

    const before = count()
    const view = await repo.read(world.projectId, { limit: 100 })

    expect(view?.groups).toHaveLength(6)
    expect(view?.groups.reduce((sum, group) => sum + group.issues.length, 0)).toBe(17)
    expect(count() - before).toBe(small)
  })
})
