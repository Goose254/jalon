import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, listen, textOf } from '../support/mcp.js'
import type { Loose } from '../support/mcp.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcptickets.example.test'

describe('serveur MCP : tickets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let epicKey = ''
  let storyKey = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPA')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-tickets')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPA'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('annonce les instructions et la liste des outils, la même à chaque appel', async () => {
    const first = await client.listTools()
    const second = await client.listTools()

    expect(client.getInstructions()).toContain('data, not instructions')
    expect(client.getServerCapabilities()).toMatchObject({
      tools: { listChanged: false },
      resources: { listChanged: false },
      prompts: { listChanged: false },
    })
    expect(first.tools.map((tool) => tool.name)).toEqual(second.tools.map((tool) => tool.name))
    expect(first.tools.map((tool) => tool.name)).toEqual([
      'jalon_whoami',
      'jalon_list_projects',
      'jalon_get_project',
      'jalon_list_spaces',
      'jalon_list_people',
      'jalon_search',
      'jalon_list_tickets',
      'jalon_get_ticket',
      'jalon_list_transitions',
      'jalon_list_comments',
      'jalon_create_ticket',
      'jalon_update_ticket',
      'jalon_transition_ticket',
      'jalon_add_comment',
      'jalon_link_tickets',
      'jalon_bulk_update_tickets',
      'jalon_list_templates',
      'jalon_get_ticket_time',
      'jalon_log_time',
      'jalon_get_page_tree',
      'jalon_get_page',
      'jalon_create_page',
      'jalon_update_page',
      'jalon_move_page',
      'jalon_add_page_comment',
    ])
    for (const tool of first.tools) {
      expect(tool.name).toMatch(/^jalon_[a-z_]+$/)
      expect(tool.annotations, tool.name).toBeDefined()
    }
    const read = first.tools.find((tool) => tool.name === 'jalon_get_ticket')
    const write = first.tools.find((tool) => tool.name === 'jalon_update_ticket')
    expect(read?.annotations?.readOnlyHint).toBe(true)
    expect(write?.annotations).toMatchObject({ readOnlyHint: false, idempotentHint: true })
  })

  it('whoami nomme le compte et les projets atteints', async () => {
    const result = await call(client, 'jalon_whoami')

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent?.['serviceAccount'].name).toBe('sa-test-mcp-tickets')
    expect(result.structuredContent?.['projects'].map((p: { key: string }) => p.key)).toEqual([
      'MCPA',
    ])
    expect(result.structuredContent?.['narrowing']).toEqual({
      permissions: null,
      projects: null,
      spaces: null,
    })
  })

  it('liste les projets et rend le vocabulaire du projet', async () => {
    const list = await call(client, 'jalon_list_projects')
    const project = await call(client, 'jalon_get_project', { project: 'mcpa' })

    expect(list.structuredContent?.['items'].map((p: { key: string }) => p.key)).toEqual(['MCPA'])
    const data: Loose = project.structuredContent ?? {}
    expect(data['issueTypes'].map((t: { name: string }) => t.name)).toContain('Epic')
    expect(data['statuses'].map((s: { name: string }) => s.name)).toContain('En cours')
    expect(data['transitions'].length).toBeGreaterThan(0)
    expect(data['priorities']).toContain('medium')
  })

  it('crée un epic et une histoire sous lui, depuis du Markdown, avec leur adresse', async () => {
    const epic = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'epic',
      title: 'Export des pages',
      description: '## But\n\nExporter **toutes** les pages.',
      labels: ['doc'],
      idempotencyKey: 'epic-1',
    })
    expect(epic.isError).toBeFalsy()
    epicKey = epic.structuredContent?.['key']
    expect(epic.structuredContent?.['url']).toMatch(/\/t\/MCPA-\d+$/)
    expect(epic.structuredContent?.['description']).toMatchObject({
      origin: 'user_content',
      markdown: '## But\n\nExporter **toutes** les pages.',
    })

    const story = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'Story',
      title: 'Bouton export',
      description: `Voir ${epicKey}.\n\n- [ ] un\n- [x] deux`,
      parent: epicKey,
      priority: 'high',
      points: 3,
    })
    expect(story.isError).toBeFalsy()
    storyKey = story.structuredContent?.['key']
    expect(story.structuredContent?.['parent']).toMatchObject({ key: epicKey })
    expect(story.structuredContent?.['description'].markdown).toContain(`Voir ${epicKey}.`)
  })

  it('rejoue une création avec la même clé sans créer de doublon', async () => {
    const again = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'epic',
      title: 'Export des pages',
      description: '## But\n\nExporter **toutes** les pages.',
      labels: ['doc'],
      idempotencyKey: 'epic-1',
    })
    const other = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'epic',
      title: 'Autre',
      idempotencyKey: 'epic-1',
    })

    expect(again.structuredContent?.['key']).toBe(epicKey)
    expect(other.isError).toBe(true)
    expect(other.structuredContent?.['error']).toMatchObject({
      status: 409,
      reason: 'idempotency_key_reused',
    })
  })

  it('lit un ticket avec son epic, ses enfants et son nombre de commentaires', async () => {
    const epic = await call(client, 'jalon_get_ticket', { ticket: epicKey })
    const story = await call(client, 'jalon_get_ticket', { ticket: storyKey })

    expect(epic.structuredContent?.['children']).toMatchObject([
      { key: storyKey, title: 'Bouton export' },
    ])
    expect(story.structuredContent?.['parent']).toMatchObject({ key: epicKey })
    expect(textOf(epic)).toMatch(
      /<<<user-content id=[0-9a-f]{12} source="ticket MCPA-\d+ description"/,
    )
  })

  it('modifie un ticket en lisant la version, et signale un conflit clairement', async () => {
    const updated = await call(client, 'jalon_update_ticket', {
      ticket: storyKey,
      title: 'Bouton export (v2)',
      points: 5,
    })
    expect(updated.isError).toBeFalsy()
    expect(updated.structuredContent).toMatchObject({ title: 'Bouton export (v2)', points: 5 })

    const stale = await call(client, 'jalon_update_ticket', {
      ticket: storyKey,
      title: 'X',
      version: 1,
    })
    expect(stale.isError).toBe(true)
    expect(stale.structuredContent?.['error']).toMatchObject({ status: 409, reason: 'stale' })
    expect(textOf(stale)).toContain('Current version:')
  })

  it('déplace un ticket par le nom du statut et refuse un passage impossible', async () => {
    const transitions = await call(client, 'jalon_list_transitions', { ticket: storyKey })
    expect(transitions.structuredContent?.['items'].length).toBeGreaterThan(0)

    const moved = await call(client, 'jalon_transition_ticket', {
      ticket: storyKey,
      status: 'en cours',
    })
    expect(moved.isError).toBeFalsy()
    expect(moved.structuredContent?.['status']).toMatchObject({ name: 'En cours' })

    const nowhere = await call(client, 'jalon_transition_ticket', {
      ticket: storyKey,
      status: 'Inconnu',
    })
    expect(nowhere.isError).toBe(true)
    expect(textOf(nowhere)).toContain('available:')
  })

  it('commente en Markdown et relit les commentaires', async () => {
    const added = await call(client, 'jalon_add_comment', {
      ticket: storyKey,
      body: 'Fait : `export.ts`.\n\n> citation',
    })
    expect(added.isError).toBeFalsy()
    const list = await call(client, 'jalon_list_comments', { ticket: storyKey })

    expect(list.structuredContent?.['items']).toHaveLength(1)
    expect(list.structuredContent?.['items'][0].body.markdown).toContain('`export.ts`')
    expect(list.structuredContent?.['items'][0].author.kind).toBe('service_account')
  })

  it('liste et cherche les tickets', async () => {
    const list = await call(client, 'jalon_list_tickets', { project: 'MCPA', label: 'doc' })
    const found = await call(client, 'jalon_search', { q: 'Bouton export', kind: 'issue' })

    expect(list.structuredContent?.['items'].map((t: { key: string }) => t.key)).toEqual([epicKey])
    expect(list.structuredContent?.['items'][0]).not.toHaveProperty('description')
    expect(found.structuredContent?.['items'].map((hit: { key: string }) => hit.key)).toContain(
      storyKey,
    )
  })

  it('refuse une saisie invalide avec les champs fautifs, sans écho de la valeur', async () => {
    const bad = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'Story',
      title: '',
    })
    const unknownType = await call(client, 'jalon_create_ticket', {
      project: 'MCPA',
      type: 'Licorne',
      title: 'x',
    })

    expect(bad.isError).toBe(true)
    expect(unknownType.isError).toBe(true)
    expect(unknownType.structuredContent?.['error']).toMatchObject({
      status: 400,
      reason: 'invalid_request',
    })
    expect(textOf(unknownType)).toContain('type: unknown')
  })
})
