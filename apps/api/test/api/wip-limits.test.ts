import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, readTicket, sprint, ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@wiplimits.example.test'
const KEYS = ['WIP']

type Column = {
  status: { id: string; name: string; wipLimit: number | null }
  total: number
  wipCount: number
}

describe("limites d'en-cours des colonnes du tableau", () => {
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

  const status = (name: keyof TicketWorld['statuses']): string => world.statuses[name]
  const setLimit = (
    name: keyof TicketWorld['statuses'],
    wipLimit: number | null,
    who = world.admin,
  ) => send(context, who, 'patch', `${world.base}/workflow/statuses/${status(name)}`, { wipLimit })
  const blocking = (value: boolean, who = world.admin) =>
    send(context, who, 'put', `${world.base}/workflow/wip-blocking`, { blocking: value })
  const move = async (number: number, name: keyof TicketWorld['statuses']) =>
    send(context, world.member, 'post', `${world.base}/board/move`, {
      issueId: (await readTicket(context, world, number)).id,
      version: (await readTicket(context, world, number)).version,
      statusId: status(name),
    })
  const board = async (): Promise<{ columns: Column[]; wipLimitsBlocking: boolean }> =>
    (await send(context, world.viewer, 'get', `${world.base}/board`)).body
  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'WIP')
  }

  it('fixe, lit et retire une limite ; elle est refusée hors bornes et à qui ne gère pas le workflow', async () => {
    await seed()

    const set = await setLimit('En cours', 2)
    const workflow = await send(context, world.viewer, 'get', `${world.base}/workflow`)
    const member = await setLimit('En cours', 3, world.member)
    const zero = await setLimit('En cours', 0)
    const huge = await setLimit('En cours', 1000)
    const cleared = await setLimit('En cours', null)

    expect(set.status).toBe(200)
    expect(set.body.wipLimit).toBe(2)
    expect(
      workflow.body.statuses.find((entry: { name: string }) => entry.name === 'En cours').wipLimit,
    ).toBe(2)
    expect(workflow.body.wipLimitsBlocking).toBe(false)
    expect([member.status, zero.status, huge.status]).toEqual([403, 400, 400])
    expect(cleared.body.wipLimit).toBeNull()
  })

  it('sans blocage, entrer dans une colonne pleine est permis ; le tableau donne le compte et la limite', async () => {
    await seed()
    await setLimit('En cours', 1)
    const a = await ticket(context, world, { title: 'A' })
    const b = await ticket(context, world, { title: 'B' })

    const first = await move(a.number, 'En cours')
    const second = await move(b.number, 'En cours')
    const view = await board()

    expect([first.status, second.status]).toEqual([200, 200])
    expect(view.wipLimitsBlocking).toBe(false)
    expect(view.columns.find((entry) => entry.status.name === 'En cours')).toMatchObject({
      status: { wipLimit: 1 },
      total: 2,
      wipCount: 2,
    })
  })

  it('avec blocage, refuse le déplacement par le tableau et par la transition, avec la raison ; sortir ou classer reste permis', async () => {
    await seed()
    await setLimit('En cours', 1)
    expect((await blocking(true)).status).toBe(204)
    expect((await blocking(true, world.member)).status).toBe(403)
    const a = await ticket(context, world, { title: 'A' })
    const b = await ticket(context, world, { title: 'B' })
    const c = await ticket(context, world, { title: 'C' })

    const first = await move(a.number, 'En cours')
    const refused = await move(b.number, 'En cours')
    const transitions = (
      await send(context, world.member, 'get', `${world.base}/issues/${c.number}/transitions`)
    ).body.transitions as { id: string; toStatus: { name: string } }[]
    const viaTransition = await send(
      context,
      world.member,
      'post',
      `${world.base}/issues/${c.number}/transitions`,
      {
        transitionId: transitions.find((entry) => entry.toStatus.name === 'En cours')?.id,
        version: c.version,
      },
    )
    const reorder = await send(context, world.admin, 'post', `${world.base}/board/move`, {
      issueId: a.id,
      version: (await readTicket(context, world, a.number)).version,
      statusId: status('En cours'),
      at: 'top',
    })
    const out = await move(a.number, 'À faire')
    const afterOut = await move(b.number, 'En cours')

    expect(first.status).toBe(200)
    expect(refused.status).toBe(409)
    expect(refused.body.reason).toBe('wip_limit_reached')
    expect(viaTransition.status).toBe(409)
    expect(viaTransition.body.reason).toBe('wip_limit_reached')
    expect(reorder.status).toBe(200)
    expect(out.status).toBe(200)
    expect(afterOut.status).toBe(200)
    expect((await readTicket(context, world, b.number)).status.name).toBe('En cours')
  })

  it('un epic ne compte pas dans la colonne, et avec les sprints seuls les tickets du sprint actif comptent', async () => {
    await seed()
    await enableSprints(context, world)
    await setLimit('En cours', 1)
    await blocking(true)
    const epic = await ticket(context, world, { title: 'Epic', typeId: world.types['Epic'] })
    await context.prisma.issue.update({
      where: { id: epic.id },
      data: { statusId: status('En cours') },
    })
    const planned = await sprint(context, world, 'Sprint')
    const inSprint = await ticket(context, world, { title: 'Dans', sprintId: planned.id })
    const outside = await ticket(context, world, { title: 'Hors' })
    const other = await ticket(context, world, { title: 'Aussi dans', sprintId: planned.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/start`, {
      startDate: '2027-03-01',
      endDate: '2027-03-15',
    })
    await context.prisma.issue.update({
      where: { id: outside.id },
      data: { statusId: status('En cours') },
    })

    const first = await move(inSprint.number, 'En cours')
    const second = await move(other.number, 'En cours')
    const view = await board()

    // L'epic et le ticket hors sprint ne remplissent pas la colonne : seul « Dans » y est.
    expect(first.status).toBe(200)
    expect(second.status).toBe(409)
    expect(view.columns.find((entry) => entry.status.name === 'En cours')?.wipCount).toBe(1)
  })
})
