import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, newSpace, purgeSpaces, restrict, user } from '../support/documents.js'
import { call, connect, listen } from '../support/mcp.js'
import type { ToolResult } from '../support/mcp.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcphidden.example.test'
const WORD = 'Zébrure'
const UNKNOWN = '00000000-0000-7000-8000-000000000009'
const NOT_FOUND = { status: 404, reason: 'not_found' }

describe('serveur MCP : ce que le jeton ne lit pas reste invisible', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let hiddenProject: { id: string; key: string }
  let hiddenTicketKey = ''
  let visibleTicketKey = ''
  let openSpace: { id: string; key: string }
  let hiddenSpace: { id: string; key: string }
  let openPage = ''
  let restrictedPage = ''
  let restrictedChild = ''
  let hiddenSpacePage = ''

  const errorOf = (result: ToolResult): unknown => result.structuredContent?.['error']
  const expectHidden = (result: ToolResult): void => {
    expect(result.isError).toBe(true)
    expect(errorOf(result)).toMatchObject(NOT_FOUND)
  }

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPH')
    const admin: Person = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const created = await send(context, world.admin, 'post', '/api/projects', {
      key: 'MCPQ',
      name: 'Projet caché',
    })
    hiddenProject = { id: created.body.id as string, key: 'MCPQ' }
    const workflow = (
      await send(context, world.admin, 'get', `/api/projects/${hiddenProject.id}/workflow`)
    ).body as { types: { id: string }[] }
    hiddenTicketKey = (
      await send(context, world.admin, 'post', `/api/projects/${hiddenProject.id}/issues`, {
        typeId: workflow.types[0]?.id,
        title: `${WORD} cachée du projet Q`,
      })
    ).body.key as string
    visibleTicketKey = (
      await createIssue(context, world, world.lead, { title: `${WORD} visible du projet P` })
    ).body.key as string

    openSpace = await newSpace(context, 'MCPHS', world.admin)
    hiddenSpace = await newSpace(context, 'MCPHT', world.admin)
    openPage = await newPage(context, openSpace.id, `${WORD} page ouverte`, null, world.admin)
    restrictedPage = await newPage(
      context,
      openSpace.id,
      `${WORD} page restreinte`,
      null,
      world.admin,
    )
    restrictedChild = await newPage(
      context,
      openSpace.id,
      `${WORD} enfant`,
      restrictedPage,
      world.admin,
    )
    hiddenSpacePage = await newPage(
      context,
      hiddenSpace.id,
      `${WORD} espace caché`,
      null,
      world.admin,
    )
    expect(
      (await restrict(context, world.admin, restrictedPage, 'view', [user(world.admin)])).status,
    ).toBe(200)
    for (const id of [openPage, restrictedPage, restrictedChild, hiddenSpacePage]) {
      await send(context, world.admin, 'get', `/api/pages/${id}`)
    }

    // Administrateur du projet et de l'espace ouvert : aucun droit sur ce qui est caché pour autant.
    const account = await seedServiceAccount(context, admin.id, 'mcp-hidden')
    await grantToServiceAccount(context, account, 'project-admin', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'space-admin', { spaceId: openSpace.id })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['MCPHS', 'MCPHT'])
    await purgePeople(context, SUFFIX, ['MCPH', 'MCPQ'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('un projet sans accord est absent des listes et de whoami, et répond « introuvable »', async () => {
    const whoami = await call(client, 'jalon_whoami')
    const projects = await call(client, 'jalon_list_projects')
    const tickets = await call(client, 'jalon_list_tickets', {})
    const byKey = await call(client, 'jalon_list_tickets', { project: hiddenProject.key })

    expect(whoami.structuredContent?.['projects'].map((p: { key: string }) => p.key)).toEqual([
      'MCPH',
    ])
    expect(projects.structuredContent?.['items'].map((p: { key: string }) => p.key)).toEqual([
      'MCPH',
    ])
    expect(tickets.structuredContent?.['items'].map((t: { key: string }) => t.key)).toEqual([
      visibleTicketKey,
    ])
    expect(byKey.structuredContent?.['items']).toEqual([])
    const unknown = await call(client, 'jalon_get_project', { project: 'ZZZZ' })
    for (const result of [
      await call(client, 'jalon_get_project', { project: hiddenProject.key }),
      await call(client, 'jalon_get_ticket', { ticket: hiddenTicketKey }),
      await call(client, 'jalon_list_transitions', { ticket: hiddenTicketKey }),
      await call(client, 'jalon_list_comments', { ticket: hiddenTicketKey }),
      await call(client, 'jalon_add_comment', { ticket: hiddenTicketKey, body: 'x' }),
      await call(client, 'jalon_update_ticket', { ticket: hiddenTicketKey, title: 'x' }),
      await call(client, 'jalon_transition_ticket', { ticket: hiddenTicketKey, status: 'Terminé' }),
      await call(client, 'jalon_create_ticket', {
        project: hiddenProject.key,
        type: 'Story',
        title: 'x',
      }),
      unknown,
    ]) {
      expectHidden(result)
      expect(result.structuredContent).toEqual(unknown.structuredContent)
    }
  })

  it('la recherche ne rend ni le ticket caché, ni la page restreinte, ni la page de l espace caché', async () => {
    const found = await call(client, 'jalon_search', { q: WORD, kind: 'all' })
    const titles = (found.structuredContent?.['items'] as { title: string }[]).map(
      (hit) => hit.title,
    )

    expect(titles.sort()).toEqual([`${WORD} page ouverte`, `${WORD} visible du projet P`])
  })

  it('une page à restriction de lecture est invisible, même pour un administrateur du projet et de l espace', async () => {
    const tree = await call(client, 'jalon_get_page_tree', { spaceId: openSpace.id })
    const ids = (tree.structuredContent?.['items'] as { id: string }[]).map((page) => page.id)

    expect(ids).toEqual([openPage])
    for (const result of [
      await call(client, 'jalon_get_page', { pageId: restrictedPage }),
      await call(client, 'jalon_get_page', { pageId: restrictedChild }),
      await call(client, 'jalon_update_page', { pageId: restrictedPage, title: 'x' }),
      await call(client, 'jalon_move_page', { pageId: restrictedChild, parentId: null }),
      await call(client, 'jalon_add_page_comment', { pageId: restrictedPage, body: 'x' }),
      await call(client, 'jalon_get_page', { pageId: UNKNOWN }),
    ]) {
      expectHidden(result)
    }
  })

  it('un espace sans accord répond « introuvable » partout, créer y compris', async () => {
    const spaces = await call(client, 'jalon_list_spaces')

    // La base de connaissances du projet visible suit le projet ; l'espace caché n'y est pas.
    expect(spaces.structuredContent?.['items'].map((s: { key: string }) => s.key)).toEqual([
      'MCPH',
      'MCPHS',
    ])
    for (const result of [
      await call(client, 'jalon_get_page_tree', { spaceId: hiddenSpace.id }),
      await call(client, 'jalon_create_page', { spaceId: hiddenSpace.id, title: 'x' }),
      await call(client, 'jalon_get_page', { pageId: hiddenSpacePage }),
      await call(client, 'jalon_move_page', {
        pageId: openPage,
        spaceId: hiddenSpace.id,
        parentId: null,
      }),
    ]) {
      expect(result.isError).toBe(true)
      expect([404, 403]).toContain(result.structuredContent?.['error'].status)
    }
    expect(
      (await call(client, 'jalon_get_page_tree', { spaceId: hiddenSpace.id })).structuredContent?.[
        'error'
      ],
    ).toMatchObject(NOT_FOUND)
  })

  it('une clé de ticket caché dans le Markdown reste du texte : aucune référence n est créée', async () => {
    const created = await call(client, 'jalon_create_page', {
      spaceId: openSpace.id,
      title: 'Citations',
      content: `Cache ${hiddenTicketKey}, visible ${visibleTicketKey}.`,
    })
    const id = created.structuredContent?.['id']
    const references = await context.prisma.contentReference.findMany({
      where: { sourceKind: 'page', sourceId: id, targetKind: 'issue' },
    })
    const page = await call(client, 'jalon_get_page', { pageId: id })

    expect(references).toHaveLength(1)
    expect(page.structuredContent?.['content'].markdown).toContain(hiddenTicketKey)
  })

  it('le HTML et les liens dangereux du Markdown restent du texte, jamais du balisage actif', async () => {
    const created = await call(client, 'jalon_create_page', {
      spaceId: openSpace.id,
      title: 'Hostile',
      content:
        '<img src=x onerror=alert(1)>\n\n[clic](javascript:alert(1))\n\n[ok](https://example.com)',
    })
    const stored = await send(
      context,
      world.admin,
      'get',
      `/api/pages/${String(created.structuredContent?.['id'])}`,
    )
    const json = JSON.stringify(stored.body.content)

    expect(created.isError).toBeFalsy()
    expect(json).not.toContain('javascript:')
    expect(json).toContain('https://example.com')
    expect(json).not.toContain('"type":"html"')
  })
})
