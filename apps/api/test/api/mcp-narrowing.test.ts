import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { call, connect, listen } from '../support/mcp.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcpnarrow.example.test'

describe('serveur MCP : la restriction du jeton vaut pour chaque outil', () => {
  let context: AccountsContext
  let world: TicketWorld
  let readOnly: Client
  let onlyB: Client
  let full: Client
  let ticketKey = ''
  let spaceId = ''
  let pageId = ''
  let otherProject: { id: string; key: string }

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPN')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const created = await send(context, world.admin, 'post', '/api/projects', {
      key: 'MCPO',
      name: 'Autre',
    })
    otherProject = { id: created.body.id as string, key: 'MCPO' }
    ticketKey = (await createIssue(context, world, world.lead, { title: 'Cible' })).body
      .key as string
    spaceId = (await newSpace(context, 'MCPNS', world.admin)).id
    pageId = await newPage(context, spaceId, 'Page cible', null, world.admin)

    const account = await seedServiceAccount(context, admin.id, 'mcp-narrow')
    await grantToServiceAccount(context, account, 'project-admin', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'project-admin', { projectId: otherProject.id })
    await grantToServiceAccount(context, account, 'space-admin', { spaceId })
    full = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
    readOnly = await connect(
      baseUrl,
      (await issueToken(context, admin.id, account, { permissions: ['project.read', 'page.read'] }))
        .token,
    )
    onlyB = await connect(
      baseUrl,
      (await issueToken(context, admin.id, account, { projects: [otherProject.id] })).token,
    )
  })

  afterAll(async () => {
    await Promise.all([full.close(), readOnly.close(), onlyB.close()])
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['MCPNS'])
    await purgePeople(context, SUFFIX, ['MCPN', 'MCPO'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it("un jeton en lecture seule lit tout ce qu'il atteint et voit chaque écriture refusée en 403 `forbidden`", async () => {
    const tools = await readOnly.listTools()

    expect(tools.tools.map((tool) => tool.name)).toEqual(
      (await full.listTools()).tools.map((tool) => tool.name),
    )
    expect((await call(readOnly, 'jalon_get_ticket', { ticket: ticketKey })).isError).toBeFalsy()
    expect((await call(readOnly, 'jalon_get_page', { pageId })).isError).toBeFalsy()
    const writes: [string, Record<string, unknown>][] = [
      ['jalon_create_ticket', { project: 'MCPN', type: 'Story', title: 'x' }],
      ['jalon_update_ticket', { ticket: ticketKey, title: 'x' }],
      ['jalon_transition_ticket', { ticket: ticketKey, status: 'En cours' }],
      ['jalon_add_comment', { ticket: ticketKey, body: 'x' }],
      ['jalon_create_page', { spaceId, title: 'x' }],
      ['jalon_update_page', { pageId, title: 'x' }],
      ['jalon_move_page', { pageId, parentId: null }],
      ['jalon_add_page_comment', { pageId, body: 'x' }],
    ]
    for (const [name, args] of writes) {
      const result = await call(readOnly, name, args)

      expect(result.isError, name).toBe(true)
      expect(result.structuredContent?.['error'], name).toMatchObject({
        status: 403,
        reason: 'forbidden',
      })
    }
    const unchanged = await call(full, 'jalon_get_ticket', { ticket: ticketKey })
    expect(unchanged.structuredContent?.['title']).toBe('Cible')
  })

  it("un jeton limité à un autre projet n'atteint le premier par aucun outil", async () => {
    const whoami = await call(onlyB, 'jalon_whoami')
    expect(whoami.structuredContent?.['projects'].map((p: { key: string }) => p.key)).toEqual([
      'MCPO',
    ])
    expect(whoami.structuredContent?.['narrowing'].projects).toEqual(['MCPO'])
    // La base de connaissances du projet suit le projet ; l'espace autonome du compte n'est pas atteint.
    expect(whoami.structuredContent?.['spaces'].map((space: { key: string }) => space.key)).toEqual(
      ['MCPO'],
    )
    expect((await call(onlyB, 'jalon_list_tickets', {})).structuredContent?.['items']).toEqual([])
    expect(
      (await call(onlyB, 'jalon_search', { q: 'Cible', kind: 'all' })).structuredContent?.['items'],
    ).toEqual([])
    const attempts: [string, Record<string, unknown>][] = [
      ['jalon_get_project', { project: 'MCPN' }],
      ['jalon_get_ticket', { ticket: ticketKey }],
      ['jalon_list_transitions', { ticket: ticketKey }],
      ['jalon_list_comments', { ticket: ticketKey }],
      ['jalon_create_ticket', { project: 'MCPN', type: 'Story', title: 'x' }],
      ['jalon_update_ticket', { ticket: ticketKey, title: 'x' }],
      ['jalon_transition_ticket', { ticket: ticketKey, status: 'En cours' }],
      ['jalon_add_comment', { ticket: ticketKey, body: 'x' }],
      ['jalon_get_page_tree', { spaceId }],
      ['jalon_get_page', { pageId }],
      ['jalon_create_page', { spaceId, title: 'x' }],
      ['jalon_update_page', { pageId, title: 'x' }],
      ['jalon_move_page', { pageId, parentId: null }],
      ['jalon_add_page_comment', { pageId, body: 'x' }],
    ]
    for (const [name, args] of attempts) {
      const result = await call(onlyB, name, args)

      expect(result.isError, name).toBe(true)
      expect(result.structuredContent?.['error'], name).toMatchObject({
        status: 404,
        reason: 'not_found',
      })
    }
    expect(
      (await call(onlyB, 'jalon_list_spaces')).structuredContent?.['items'].map(
        (space: { key: string }) => space.key,
      ),
    ).toEqual(['MCPO'])
  })
})
