import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, history, readTicket, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@planningfields.example.test'
const KEYS = ['PLF']

describe('planification : points, début et filtres des tickets', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'PLF')
  }
  const patch = async (number: number, body: object) =>
    send(context, world.admin, 'patch', `${world.base}/issues/${number}`, {
      version: (await readTicket(context, world, number)).version,
      ...body,
    })
  const list = async (query: string): Promise<number[]> =>
    (
      await send(
        context,
        world.member,
        'get',
        `${world.base}/issues?sort=number&order=asc&${query}`,
      )
    ).body.issues.map((row: { number: number }) => row.number)

  it('les points valent de 0 à 999 avec une décimale au plus, et null les efface', async () => {
    await seed()
    const created = await ticket(context, world, { title: 'A', points: 0.5 })

    const accepted = []
    for (const points of [0, 13, 8.5, 999]) {
      accepted.push((await patch(created.number, { points })).body.points)
    }
    const refused = []
    for (const points of [-1, 1000, 1.25, '3', 0.05, true]) {
      refused.push((await patch(created.number, { points })).status)
    }
    const cleared = await patch(created.number, { points: null })

    expect(created.points).toBe(0.5)
    expect(accepted).toEqual([0, 13, 8.5, 999])
    expect(refused).toEqual([400, 400, 400, 400, 400, 400])
    expect(cleared.body.points).toBeNull()
    expect(
      (await createIssue(context, world, world.admin, { title: 'X', points: 1000 })).status,
    ).toBe(400)
  })

  it('une modification de points ou de début écrit une ligne d historique, aucune quand la valeur ne change pas', async () => {
    await seed()
    const created = await ticket(context, world, { title: 'A', points: 3 })

    await patch(created.number, { points: 5, startDate: '2027-04-01' })
    const same = await patch(created.number, { points: 5, startDate: '2027-04-01' })
    await patch(created.number, { points: null, startDate: null })

    expect(same.status).toBe(200)
    // Les lignes d'une même écriture partagent la date : l'ordre entre elles n'est pas garanti.
    const rows = (await history(context, world, created.number))
      .filter((row) => ['points', 'startDate'].includes(row.field))
      .map((row) => `${row.field}: ${JSON.stringify(row.before)} -> ${JSON.stringify(row.after)}`)
    expect(rows.sort()).toEqual(
      [
        'points: 3 -> 5',
        'startDate: null -> "2027-04-01"',
        'points: 5 -> null',
        'startDate: "2027-04-01" -> null',
      ].sort(),
    )
  })

  it('le début de la lecture porte rang, points, début, sprint et version corrigée', async () => {
    await seed()

    const created = await ticket(context, world, { title: 'A', startDate: '2027-04-01' })

    expect(created).toMatchObject({
      points: null,
      startDate: '2027-04-01',
      sprint: null,
      fixVersion: null,
    })
    expect(created.rank).toEqual(expect.any(String))
  })

  it('filtre par sprint, version, none et estimation, et refuse une valeur invalide', async () => {
    await seed()
    await enableSprints(context, world)
    const planned = await sprint(context, world, 'Un')
    const release = (
      await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
    ).body
    const a = await ticket(context, world, { title: 'A', points: 1, sprintId: planned.id })
    const b = await ticket(context, world, { title: 'B', fixVersionId: release.id })
    const c = await ticket(context, world, { title: 'C', points: 2 })

    const results = {
      sprint: await list(`sprint=${planned.id}`),
      noSprint: await list('sprint=none'),
      either: await list(`sprint=${planned.id}&sprint=none`),
      version: await list(`version=${release.id}`),
      noVersion: await list('version=none'),
      estimated: await list('hasPoints=true'),
      unestimated: await list('hasPoints=false'),
      combined: await list(`sprint=none&hasPoints=true`),
    }
    const bad = await send(context, world.member, 'get', `${world.base}/issues?sprint=abc`)
    const badPoints = await send(
      context,
      world.member,
      'get',
      `${world.base}/issues?hasPoints=peutetre`,
    )

    expect(results).toEqual({
      sprint: [a.number],
      noSprint: [b.number, c.number],
      either: [a.number, b.number, c.number],
      version: [b.number],
      noVersion: [a.number, c.number],
      estimated: [a.number, c.number],
      unestimated: [b.number],
      combined: [c.number],
    })
    expect([bad.status, badPoints.status]).toEqual([400, 400])
  })

  it('un filtre enregistré garde les nouveaux critères', async () => {
    await seed()
    await ticket(context, world, { title: 'A', points: 1 })

    const saved = await send(context, world.member, 'post', '/api/filters', {
      name: 'Estimés',
      projectId: world.projectId,
      query: { hasPoints: true, sprint: ['none'], sort: 'rank' },
    })

    expect(saved.status).toBe(201)
    expect(saved.body.query).toMatchObject({ hasPoints: true, sprint: ['none'], sort: 'rank' })
  })
})
