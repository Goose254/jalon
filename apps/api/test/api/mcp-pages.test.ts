import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newSpace, purgeSpaces } from '../support/documents.js'
import { call, connect, listen, textOf } from '../support/mcp.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcppages.example.test'

describe('serveur MCP : documents', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let spaceId = ''
  let ticketKey = ''
  let pageId = ''
  let childId = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPB')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const space = await newSpace(context, 'MCPBS', world.admin)
    spaceId = space.id
    ticketKey = (await createIssue(context, world, world.admin, { title: 'Source' })).body
      .key as string
    const account = await seedServiceAccount(context, admin.id, 'mcp-pages')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'space-admin', { spaceId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgeSpaces(context, ['MCPBS'])
    await purgePeople(context, SUFFIX, ['MCPB'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('liste les espaces et crée une page depuis du Markdown : tableau, encadré, référence de ticket', async () => {
    const spaces = await call(client, 'jalon_list_spaces')
    expect(spaces.structuredContent?.['items'].map((s: { key: string }) => s.key)).toContain(
      'MCPBS',
    )

    const created = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Export',
      content: `# Export\n\nVoir ${ticketKey}.\n\n| a | b |\n| --- | --- |\n| 1 | **2** |\n\n> [!WARNING]\n> Attention\n`,
      idempotencyKey: 'page-1',
    })
    expect(created.isError).toBeFalsy()
    pageId = created.structuredContent?.['id']
    expect(created.structuredContent?.['url']).toContain(`/espaces/MCPBS/pages/${pageId}`)

    const again = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Export',
      content: `# Export\n\nVoir ${ticketKey}.\n\n| a | b |\n| --- | --- |\n| 1 | **2** |\n\n> [!WARNING]\n> Attention\n`,
      idempotencyKey: 'page-1',
    })
    expect(again.structuredContent?.['id']).toBe(pageId)
  })

  it('relit la page en Markdown : le tableau et la référence font l aller-retour', async () => {
    const page = await call(client, 'jalon_get_page', { pageId })
    const content = page.structuredContent?.['content']

    expect(content.origin).toBe('user_content')
    expect(content.markdown).toContain(`Voir ${ticketKey}.`)
    expect(content.markdown).toContain('| a | b |')
    expect(content.markdown).toContain('| 1 | **2** |')
    expect(content.markdown).toContain('**Attention**')
    expect(textOf(page)).toMatch(/<<<end-user-content id=[0-9a-f]{12}>>>/)
    // La clé du ticket est devenue une référence indexée, pas du texte.
    const references = await context.prisma.contentReference.count({
      where: { sourceKind: 'page', sourceId: pageId, targetKind: 'issue' },
    })
    expect(references).toBe(1)
  })

  it('met à jour le contenu avec baseUpdatedAt et refuse d écraser une page modifiée', async () => {
    const read = await call(client, 'jalon_get_page', { pageId })
    const base = read.structuredContent?.['updatedAt']
    const updated = await call(client, 'jalon_update_page', {
      pageId,
      title: 'Export v2',
      content: '# Export\n\nRéécrit.',
      baseUpdatedAt: base,
    })
    expect(updated.isError).toBeFalsy()
    expect(updated.structuredContent?.['title']).toBe('Export v2')

    const stale = await call(client, 'jalon_update_page', {
      pageId,
      content: 'Trop tard',
      baseUpdatedAt: base,
    })
    expect(stale.isError).toBe(true)
    expect(stale.structuredContent?.['error']).toMatchObject({ status: 409, reason: 'page_stale' })
    const after = await call(client, 'jalon_get_page', { pageId })
    expect(after.structuredContent?.['content'].markdown).toContain('Réécrit.')
  })

  it("crée un dossier et un enfant, lit l'arbre borné et déplace la page", async () => {
    const folder = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Dossier',
      kind: 'folder',
    })
    const folderId = folder.structuredContent?.['id']
    const child = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Enfant',
      parentId: folderId,
      content: 'Texte',
    })
    childId = child.structuredContent?.['id']

    const tree = await call(client, 'jalon_get_page_tree', { spaceId })
    expect(tree.structuredContent?.['items'].map((n: { id: string }) => n.id)).toEqual(
      expect.arrayContaining([pageId, folderId, childId]),
    )
    const shallow = await call(client, 'jalon_get_page_tree', { spaceId, depth: 1 })
    expect(shallow.structuredContent?.['items'].map((n: { id: string }) => n.id)).not.toContain(
      childId,
    )
    expect(shallow.structuredContent?.['truncated']).toBe(true)

    const moved = await call(client, 'jalon_move_page', {
      pageId: childId,
      parentId: null,
      at: 'top',
    })
    expect(moved.isError).toBeFalsy()
    expect(moved.structuredContent?.['parentId']).toBeNull()
  })

  it('commente une page', async () => {
    const comment = await call(client, 'jalon_add_page_comment', { pageId, body: 'Relu.' })

    expect(comment.isError).toBeFalsy()
    expect(comment.structuredContent?.['body'].markdown).toBe('Relu.')
  })

  it('coupe une page longue avec un repère et laisse lire la suite par offset', async () => {
    const long = Array.from(
      { length: 4000 },
      (_unused, index) => `Ligne ${String(index)} du texte.`,
    ).join('\n\n')
    const created = await call(client, 'jalon_create_page', {
      spaceId,
      title: 'Longue',
      content: long,
    })
    const id = created.structuredContent?.['id']
    const first = await call(client, 'jalon_get_page', { pageId: id })
    const content = first.structuredContent?.['content']

    expect(content.truncated).toBe(true)
    expect(textOf(first)).toContain('Truncated')
    const rest = await call(client, 'jalon_get_page', { pageId: id, offset: content.nextOffset })
    expect(rest.structuredContent?.['content'].markdown.length).toBeGreaterThan(0)
    expect(
      content.markdown.length + rest.structuredContent?.['content'].markdown.length,
    ).toBeLessThanOrEqual(content.totalChars)
  })

  it('lit ticket et page comme ressources, sans rien lister', async () => {
    const templates = await client.listResourceTemplates()
    const ticket = await client.readResource({ uri: `jalon://ticket/${ticketKey}` })
    const page = await client.readResource({ uri: `jalon://page/${pageId}` })

    expect(templates.resourceTemplates.map((t) => t.uriTemplate).sort()).toEqual([
      'jalon://page/{id}',
      'jalon://ticket/{key}',
    ])
    expect((await client.listResources()).resources).toEqual([])
    expect(JSON.stringify(ticket.contents[0])).toContain(ticketKey)
    expect(JSON.stringify(page.contents[0])).toContain('Réécrit.')
    await expect(
      client.readResource({ uri: 'jalon://page/00000000-0000-7000-8000-000000000009' }),
    ).rejects.toThrow(/404 not_found/)
  })

  it("propose l'invite d'enregistrement d'une fonctionnalité", async () => {
    const prompts = await client.listPrompts()
    const prompt = await client.getPrompt({
      name: 'jalon_record_feature',
      arguments: { project: 'MCPB', feature: 'Export' },
    })

    expect(prompts.prompts.map((p) => p.name)).toEqual(['jalon_record_feature'])
    expect(JSON.stringify(prompt.messages)).toContain('jalon_search')
  })
})
