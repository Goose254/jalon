import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { finish, ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@epics.example.test'
const KEYS = ['EPC']

describe('planification : epics et feuille de route', () => {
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
    world = await seedTicketWorld(context, SUFFIX, 'EPC')
  }

  it("l'avancement d'un epic compte ses enfants par catégorie de statut et leurs points", async () => {
    await seed()
    const epic = await ticket(context, world, {
      title: 'Epic',
      typeId: world.types.Epic,
      startDate: '2027-01-01',
      dueDate: '2027-03-31',
    })
    const empty = await ticket(context, world, { title: 'Vide', typeId: world.types.Epic })
    const todo = await ticket(context, world, { title: 'A faire', parentId: epic.id, points: 2 })
    const doing = await ticket(context, world, { title: 'En cours', parentId: epic.id, points: 3 })
    const done = await ticket(context, world, { title: 'Fini', parentId: epic.id, points: 5 })
    await ticket(context, world, { title: 'Sans epic', points: 8 })
    await send(context, world.admin, 'post', `${world.base}/issues/${doing.number}/transitions`, {
      transitionId: (
        await send(context, world.admin, 'get', `${world.base}/issues/${doing.number}/transitions`)
      ).body.transitions.find(
        (entry: { toStatus: { name: string } }) => entry.toStatus.name === 'En cours',
      ).id,
      version: 1,
    })
    await finish(context, world, done.number)

    const listed = await send(context, world.viewer, 'get', `${world.base}/epics`)

    expect(listed.status).toBe(200)
    expect(listed.body).toMatchObject({ total: 2, beyond: 0 })
    expect(listed.body.epics[0]).toMatchObject({
      key: `EPC-${epic.number}`,
      title: 'Epic',
      startDate: '2027-01-01',
      dueDate: '2027-03-31',
      status: { category: 'todo' },
      progress: { total: 3, todo: 1, inProgress: 1, done: 1, points: { total: 10, done: 5 } },
    })
    expect(listed.body.epics[1]).toMatchObject({
      key: `EPC-${empty.number}`,
      progress: { total: 0, todo: 0, inProgress: 0, done: 0, points: { total: 0, done: 0 } },
    })
    expect(todo.number).toBeGreaterThan(0)
  })

  it('la feuille de route donne les epics datés et les versions pas encore archivées', async () => {
    await seed()
    await ticket(context, world, {
      title: 'Epic',
      typeId: world.types.Epic,
      startDate: '2027-01-01',
      dueDate: '2027-02-01',
    })
    const open = (
      await send(context, world.lead, 'post', `${world.base}/versions`, {
        name: 'v1',
        releaseDate: '2027-02-01',
      })
    ).body
    const old = (
      await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'ancienne' })
    ).body
    await send(context, world.lead, 'post', `${world.base}/versions/${old.id}/archive`)

    const roadmap = await send(context, world.viewer, 'get', `${world.base}/roadmap`)

    expect(roadmap.status).toBe(200)
    expect(roadmap.body.epics).toHaveLength(1)
    expect(roadmap.body.epics[0]).toMatchObject({ startDate: '2027-01-01', dueDate: '2027-02-01' })
    expect(roadmap.body.versions.map((entry: { id: string }) => entry.id)).toEqual([open.id])
    expect(roadmap.body).toMatchObject({ total: 1, beyond: 0 })
  })

  it('une personne qui ne lit pas le projet reçoit le même 404 que pour un projet inconnu', async () => {
    await seed()

    const hidden = await send(context, world.outsider, 'get', `${world.base}/roadmap`)
    const unknown = await send(
      context,
      world.outsider,
      'get',
      '/api/projects/00000000-0000-7000-8000-000000000009/roadmap',
    )

    expect([hidden.status, unknown.status]).toEqual([404, 404])
    expect(hidden.body).toEqual(unknown.body)
  })
})
