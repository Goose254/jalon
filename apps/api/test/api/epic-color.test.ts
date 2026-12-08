import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, listen } from '../support/mcp.js'
import { send, withInstanceRole } from '../support/people.js'
import { readTicket, ticket } from '../support/planning.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@epic-color.example.test'
const KEYS = ['ECL']

describe("couleur d'un epic", () => {
  let context: AccountsContext
  let world: TicketWorld
  let baseUrl = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listen(context)
    await purgeTickets(context, SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ECL')
  })

  afterEach(async () => {
    await context.prisma.domainEventOutbox.deleteMany({ where: { projectId: world.projectId } })
    await purgeServiceAccounts(context)
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const patch = (who: TicketWorld['admin'], number: number, body: Record<string, unknown>) =>
    send(context, who, 'patch', `${world.base}/issues/${number}`, body)
  const epic = (body: Record<string, unknown> = {}) =>
    ticket(context, world, { title: 'Portail', typeId: world.types.Epic, ...body })

  it("se pose à la création, change, puis se retire, avec une ligne d'historique à chaque fois", async () => {
    const created = await epic({ epicColor: 'ok' })
    expect(created).toMatchObject({ epicColor: 'ok', version: 1 })

    const changed = await patch(world.admin, created.number, { epicColor: 'warn', version: 1 })
    expect(changed.status).toBe(200)
    expect(changed.body).toMatchObject({ epicColor: 'warn', version: 2 })

    const cleared = await patch(world.admin, created.number, { epicColor: null, version: 2 })
    expect(cleared.status).toBe(200)
    expect(cleared.body).toMatchObject({ epicColor: null, version: 3 })

    const history = await send(
      context,
      world.admin,
      'get',
      `${world.base}/issues/${created.number}/history`,
    )
    expect(
      history.body.changes
        .filter((change: { field: string }) => change.field === 'epicColor')
        .map((change: { before: unknown; after: unknown }) => [change.before, change.after]),
    ).toEqual(
      expect.arrayContaining([
        ['ok', 'warn'],
        ['warn', null],
      ]),
    )
  })

  it("une version périmée est refusée et l'écriture identique n'écrit rien", async () => {
    const created = await epic({ epicColor: 'info' })

    expect((await patch(world.admin, created.number, { epicColor: 'ok', version: 9 })).status).toBe(
      409,
    )
    const same = await patch(world.admin, created.number, { epicColor: 'info', version: 1 })
    expect(same.body).toMatchObject({ epicColor: 'info', version: 1 })
  })

  it("est refusée sur un ticket qui n'est pas un epic, et pour un nom hors de la palette", async () => {
    const story = await ticket(context, world, { title: 'Histoire' })
    const created = await epic()

    const onStory = await patch(world.admin, story.number, { epicColor: 'ok', version: 1 })
    const atCreation = await createIssue(context, world, world.admin, {
      title: 'Tâche colorée',
      epicColor: 'ok',
    })
    const unknown = await patch(world.admin, created.number, { epicColor: 'purple', version: 1 })
    const hex = await createIssue(context, world, world.admin, {
      title: 'Epic',
      typeId: world.types.Epic,
      epicColor: '#ff0000',
    })

    expect([onStory.status, atCreation.status, unknown.status, hex.status]).toEqual([
      400, 400, 400, 400,
    ])
    expect((await readTicket(context, world, story.number)).epicColor).toBeNull()
  })

  it('accepte les teintes propres aux epics, au-delà de la palette commune', async () => {
    const created = await epic({ epicColor: 'orange' })
    expect(created).toMatchObject({ epicColor: 'orange', version: 1 })

    const changed = await patch(world.admin, created.number, { epicColor: 'teal', version: 1 })

    expect(changed.status).toBe(200)
    expect(changed.body).toMatchObject({ epicColor: 'teal', version: 2 })
  })

  it("passer l'epic à un autre type retire sa couleur, avec sa ligne d'historique", async () => {
    const created = await epic({ epicColor: 'danger' })

    const converted = await patch(world.admin, created.number, {
      typeId: world.types.Story,
      version: 1,
    })

    expect(converted.status).toBe(200)
    expect(converted.body).toMatchObject({ epicColor: null, type: { isEpic: false } })
    const both = await patch(world.admin, converted.body.number, {
      typeId: world.types.Epic,
      epicColor: 'ok',
      version: converted.body.version,
    })
    expect(both.body).toMatchObject({ epicColor: 'ok', type: { isEpic: true } })
    const refused = await patch(world.admin, created.number, {
      typeId: world.types.Story,
      epicColor: 'ok',
      version: both.body.version,
    })
    expect(refused.status).toBe(400)
  })

  it('demande le droit de modifier le ticket', async () => {
    const created = await epic()

    const viewer = await patch(world.viewer, created.number, { epicColor: 'ok', version: 1 })
    const otherMember = await patch(world.otherMember, created.number, {
      epicColor: 'ok',
      version: 1,
    })
    const lead = await patch(world.lead, created.number, { epicColor: 'ok', version: 1 })

    expect([viewer.status, otherMember.status, lead.status]).toEqual([403, 403, 200])
  })

  it("l'événement issue.updated nomme le champ changé", async () => {
    const created = await epic()
    await context.prisma.domainEventOutbox.deleteMany({ where: { projectId: world.projectId } })

    await patch(world.admin, created.number, { epicColor: 'accent', version: 1 })

    const rows = await context.prisma.domainEventOutbox.findMany({
      where: { projectId: world.projectId },
    })
    expect(
      rows.map((row) => [row.name, (row.payload as { changedFields: string[] }).changedFields]),
    ).toEqual([['issue.updated', ['epicColor']]])
  })

  it("la couleur suit l'epic partout où il est cité : parent, tableau, backlog, epics, feuille de route", async () => {
    const created = await epic({ epicColor: 'ok', startDate: '2027-01-01', dueDate: '2027-02-01' })
    const child = await ticket(context, world, { title: 'Enfant', parentId: created.id })
    const subtask = await ticket(context, world, {
      title: 'Sous-tâche',
      typeId: world.types['Sous-tâche'],
      parentId: child.id,
    })
    const get = async (path: string) => (await send(context, world.viewer, 'get', path)).body

    const read = await readTicket(context, world, child.number)
    const list = await get(`${world.base}/issues`)
    const board = await get(`${world.base}/board`)
    const backlog = await get(`${world.base}/backlog`)
    const epics = await get(`${world.base}/epics`)
    const roadmap = await get(`${world.base}/roadmap`)

    const parent = { id: created.id, epicColor: 'ok' }
    expect(read.parent).toMatchObject(parent)
    expect(list.issues.find((issue: { id: string }) => issue.id === child.id).parent).toMatchObject(
      parent,
    )
    expect(
      board.columns
        .flatMap((column: { issues: { id: string }[] }) => column.issues)
        .find((issue: { id: string }) => issue.id === child.id).parent,
    ).toMatchObject(parent)
    expect(
      backlog.groups
        .flatMap((group: { issues: { id: string }[] }) => group.issues)
        .find((issue: { id: string }) => issue.id === child.id).parent,
    ).toMatchObject(parent)
    expect(epics.epics[0]).toMatchObject({ id: created.id, epicColor: 'ok', version: 1 })
    expect(roadmap.epics[0]).toMatchObject({ id: created.id, epicColor: 'ok' })
    expect((await readTicket(context, world, subtask.number)).parent).toMatchObject({
      id: child.id,
      epicColor: null,
    })
  })

  it("l'API publique et MCP montrent la couleur et l'acceptent sur un epic", async () => {
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'epic-color')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    const token = (await issueToken(context, admin.id, account)).token
    const client: Client = await connect(baseUrl, token)
    try {
      const created = await v1(context, 'post', '/projects/ECL/tickets', token).send({
        title: 'Epic public',
        typeId: world.types.Epic,
        epicColor: 'sky',
      })
      expect(created.status).toBe(201)
      expect(created.body.epicColor).toBe('sky')
      const child = await v1(context, 'post', '/projects/ECL/tickets', token).send({
        title: 'Enfant',
        typeId: world.types.Story,
        parentId: created.body.id,
      })
      expect(child.body.parent).toEqual({
        id: created.body.id,
        key: created.body.key,
        title: 'Epic public',
        epicColor: 'sky',
      })

      const updated = await call(client, 'jalon_update_ticket', {
        ticket: created.body.key,
        epicColor: 'magenta',
      })
      expect(updated.isError).not.toBe(true)
      expect(updated.structuredContent?.['epicColor']).toBe('magenta')
      const refused = await call(client, 'jalon_update_ticket', {
        ticket: child.body.key,
        epicColor: 'warn',
      })
      expect(refused.isError).toBe(true)
      const read = await call(client, 'jalon_get_ticket', { ticket: child.body.key })
      expect(read.structuredContent?.['parent']).toMatchObject({ epicColor: 'magenta' })
    } finally {
      await client.close()
    }
  })
})
