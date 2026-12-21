import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { call, connect, listen } from '../support/mcp.js'
import type { Loose } from '../support/mcp.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcpparity.example.test'

type Json = Loose

/** Retire ce que seul MCP ajoute ou transforme : l'adresse et le texte riche en Markdown. */
const withoutMcpFields = (value: Json, ...extra: string[]): Json => {
  const copy = { ...value }
  for (const key of ['url', 'description', 'content', 'body', ...extra]) {
    delete copy[key]
  }

  return copy
}

describe('serveur MCP : la même opération par /api/v1 et par MCP rend la même ressource', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let token = ''
  let spaceId = ''
  let pageId = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPP')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    spaceId = (await newSpace(context, 'MCPPS', world.admin)).id
    pageId = await newPage(context, spaceId, 'Page', null, world.admin)
    const account = await seedServiceAccount(context, admin.id, 'mcp-parity')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'space-admin', { spaceId })
    token = (await issueToken(context, admin.id, account)).token
    client = await connect(baseUrl, token)
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['MCPPS'])
    await purgePeople(context, SUFFIX, ['MCPP'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('les projets, les espaces et la recherche', async () => {
    const projects = await v1(context, 'get', '/projects', token)
    const spaces = await v1(context, 'get', '/spaces', token)
    const project = await v1(context, 'get', '/projects/MCPP', token)

    expect((await call(client, 'jalon_list_projects')).structuredContent).toEqual(projects.body)
    expect((await call(client, 'jalon_list_spaces')).structuredContent).toEqual(spaces.body)
    expect(
      (await call(client, 'jalon_get_project', { project: 'MCPP' })).structuredContent?.['project'],
    ).toEqual(project.body)
  })

  it('un ticket créé des deux façons, puis lu, listé, déplacé et commenté', async () => {
    const viaApi = await v1(context, 'post', '/projects/MCPP/tickets', token).send({
      typeId: world.types['Story'],
      title: 'Parité',
      priority: 'high',
      labels: ['a', 'b'],
      points: 2,
    })
    const viaMcp = await call(client, 'jalon_create_ticket', {
      project: 'MCPP',
      type: 'Story',
      title: 'Parité',
      priority: 'high',
      labels: ['a', 'b'],
      points: 2,
    })
    const strip = (ticket: Json): Json =>
      withoutMcpFields(ticket, 'id', 'key', 'number', 'createdAt', 'updatedAt')

    expect(viaApi.status).toBe(201)
    expect(strip(viaMcp.structuredContent as Json)).toEqual(strip(viaApi.body as Json))

    const key = (viaMcp.structuredContent as Json)['key'] as string
    const read = await v1(context, 'get', `/tickets/${key}`, token)
    const mcpRead = await call(client, 'jalon_get_ticket', { ticket: key })
    expect(
      withoutMcpFields(mcpRead.structuredContent as Json, 'children', 'childrenTruncated', 'links'),
    ).toEqual(withoutMcpFields(read.body as Json))

    const list = await v1(context, 'get', '/tickets?label=a', token)
    const mcpList = await call(client, 'jalon_list_tickets', { label: 'a', view: 'full' })
    expect(
      (mcpList.structuredContent as Json)['items'].map((item: Json) => withoutMcpFields(item)),
    ).toEqual((list.body.items as Json[]).map((item) => withoutMcpFields(item)))

    const transitions = await v1(context, 'get', `/tickets/${key}/transitions`, token)
    expect(
      (await call(client, 'jalon_list_transitions', { ticket: key })).structuredContent,
    ).toEqual(transitions.body)
    const target = (transitions.body.items as Json[])[0] as Json
    const moved = await call(client, 'jalon_transition_ticket', {
      ticket: key,
      transitionId: target['id'],
    })
    const after = await v1(context, 'get', `/tickets/${key}`, token)
    expect(withoutMcpFields(moved.structuredContent as Json)).toEqual(
      withoutMcpFields(after.body as Json),
    )

    await call(client, 'jalon_add_comment', { ticket: key, body: 'Un **commentaire**.' })
    const comments = await v1(context, 'get', `/tickets/${key}/comments`, token)
    const mcpComments = await call(client, 'jalon_list_comments', { ticket: key })
    expect(
      (mcpComments.structuredContent as Json)['items'].map((item: Json) => withoutMcpFields(item)),
    ).toEqual((comments.body.items as Json[]).map((item) => withoutMcpFields(item)))
    expect(
      comments.body.items[0].body.content[0].content.some(
        (node: Json) => node['marks']?.[0]?.type === 'bold',
      ),
    ).toBe(true)
  })

  it('une page : arbre, lecture, création, contenu et commentaires', async () => {
    const tree = await v1(context, 'get', `/spaces/${spaceId}/pages`, token)
    const mcpTree = await call(client, 'jalon_get_page_tree', { spaceId })
    expect(
      (mcpTree.structuredContent as Json)['items'].map((node: Json) =>
        withoutMcpFields(node, 'depth'),
      ),
    ).toEqual(tree.body.items)

    const read = await v1(context, 'get', `/pages/${pageId}`, token)
    const mcpRead = await call(client, 'jalon_get_page', { pageId })
    expect(withoutMcpFields(mcpRead.structuredContent as Json)).toEqual(
      withoutMcpFields(read.body as Json),
    )

    const viaMcp = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Même contenu',
      content: '## Titre\n\nUn **gras**.\n\n- a\n- b',
    })
    const viaApi = await v1(context, 'post', `/spaces/${spaceId}/pages`, token).send({
      title: 'Même contenu',
      content: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Titre' }] },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Un ' },
              { type: 'text', text: 'gras', marks: [{ type: 'bold' }] },
              { type: 'text', text: '.' },
            ],
          },
          {
            type: 'bulletList',
            content: ['a', 'b'].map((text) => ({
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
            })),
          },
        ],
      },
    })
    const mcpDoc = await v1(
      context,
      'get',
      `/pages/${String((viaMcp.structuredContent as Json)['id'])}`,
      token,
    )
    expect(mcpDoc.body.content).toEqual(viaApi.body.content)

    await call(client, 'jalon_add_page_comment', { pageId, body: 'Relu.' })
    const comments = await v1(context, 'get', `/pages/${pageId}/comments`, token)
    const mcpComments = await call(client, 'jalon_search', { q: 'Même contenu', kind: 'page' })
    const search = await v1(context, 'get', '/search?q=M%C3%AAme%20contenu&kind=page', token)
    expect((comments.body.items as Json[]).length).toBe(1)
    expect(
      (mcpComments.structuredContent as Json)['items'].map((item: Json) => withoutMcpFields(item)),
    ).toEqual((search.body.items as Json[]).map((item) => withoutMcpFields(item)))
  })
})
