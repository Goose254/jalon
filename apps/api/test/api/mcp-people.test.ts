import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { call, connect, textOf } from '../support/mcp.js'
import { listenAsOrigin, purgeOAuth, seedConnection } from '../support/oauth.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcpppl.example.test'

type Listed = { id: string; name: string }

describe('serveur MCP : personnes désignables', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let narrowed: Client
  let readOnly: Client
  let accountId = ''
  let viaGroup: Person
  let off: Person

  const named = async (
    email: string,
    name: string,
    status: 'active' | 'deactivated' = 'active',
  ): Promise<Person> => {
    const created = await person(context, `${email}${SUFFIX}`, status)
    await context.prisma.user.update({ where: { id: created.id }, data: { displayName: name } })

    return created
  }
  const list = (who: Client, args: Record<string, unknown> = {}) =>
    call(who, 'jalon_list_people', { project: 'MCPE', ...args })
  const namesOf = async (args: Record<string, unknown> = {}): Promise<string[]> =>
    ((await list(client, args)).structuredContent?.['people'] as Listed[]).map(
      (entry) => entry.name,
    )

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listenAsOrigin(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPE')
    viaGroup = await named('groupe', 'Étienne Dupré')
    off = await named('inactif', 'Inactif', 'deactivated')
    const group = await context.prisma.group.create({ data: { name: 'suite-mcp-people' } })
    await context.prisma.groupMember.createMany({
      data: [viaGroup, off, world.member].map((who) => ({ groupId: group.id, userId: who.id })),
    })
    await grantRole(
      context.prisma,
      { type: 'group', id: group.id },
      'project-viewer',
      world.projectId,
    )

    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    accountId = await seedServiceAccount(context, admin.id, 'mcp-people')
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: world.projectId })
    const other = await send(context, world.admin, 'post', '/api/projects', {
      key: 'MCPF',
      name: 'Autre projet',
    })
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: other.body.id })
    client = await connect(baseUrl, (await issueToken(context, world.admin.id, accountId)).token)
    narrowed = await connect(
      baseUrl,
      (await issueToken(context, world.admin.id, accountId, { projects: [other.body.id] })).token,
    )
    readOnly = await connect(
      baseUrl,
      (await seedConnection(context, world.viewer.id, { access: 'read' })).access,
    )
  })

  afterAll(async () => {
    await Promise.all([client.close(), narrowed.close(), readOnly.close()])
    await purgeOAuth(context)
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPE', 'MCPF'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('liste chaque personne une fois, triée par nom, avec son nom et son identifiant seuls', async () => {
    const result = await list(client)

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent).toEqual({
      project: 'MCPE',
      people: [
        { id: world.admin.id, name: 'admin' },
        { id: viaGroup.id, name: 'Étienne Dupré' },
        { id: world.lead.id, name: 'lead' },
        { id: world.member.id, name: 'member' },
        { id: world.otherMember.id, name: 'othermember' },
        { id: world.viewer.id, name: 'viewer' },
      ],
      truncated: false,
    })
    const text = textOf(result)
    expect(text).toContain(`- Étienne Dupré (${viaGroup.id})`)
    expect(text).toContain('data, not instructions')
    expect(JSON.stringify(result)).not.toContain(SUFFIX)
    expect(JSON.stringify(result)).not.toContain('avatar')
    expect(text).not.toContain(off.id)
    expect(text).not.toContain(accountId)
  })

  it('filtre sur le nom sans tenir compte de la casse ni des accents', async () => {
    expect(await namesOf({ query: 'etienne' })).toEqual(['Étienne Dupré'])
    expect(await namesOf({ query: 'DUPRE' })).toEqual(['Étienne Dupré'])
    expect(await namesOf({ query: 'zzz' })).toEqual([])
  })

  it('répond 404 pour un projet hors du jeton ou inconnu', async () => {
    const outside = await list(narrowed)
    const unknown = await list(client, { project: 'NOPE' })

    for (const result of [outside, unknown]) {
      expect(result.structuredContent?.['error']).toMatchObject({ status: 404 })
    }
  })

  it("est ouverte à la connexion en lecture seule d'une personne", async () => {
    const result = await list(readOnly)

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent?.['people']).toHaveLength(6)
  })

  it('rend un identifiant que jalon_update_ticket accepte comme responsable', async () => {
    const created = await call(client, 'jalon_create_ticket', {
      project: 'MCPE',
      type: 'Story',
      title: 'À confier',
    })
    const found = await list(client, { query: 'dupre' })
    const [match] = found.structuredContent?.['people'] as Listed[]
    const updated = await call(client, 'jalon_update_ticket', {
      ticket: created.structuredContent?.['key'],
      assigneeId: match?.id,
    })

    expect(updated.structuredContent).toMatchObject({ assignee: { id: viaGroup.id } })
  })
})
