import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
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

const SUFFIX = '@mcplist.example.test'

describe('serveur MCP : liste compacte des tickets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let client: Client
  let doneKey = ''
  let assignedKey = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPL')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-list')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
    const assigned = await createIssue(context, world, world.lead, {
      title: 'Ticket assigné',
      assigneeId: world.member.id,
      description: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    assignedKey = assigned.body.key as string
    const done = await createIssue(context, world, world.lead, { title: 'Ticket terminé' })
    doneKey = done.body.key as string
    await context.prisma.issue.update({
      where: { id: done.body.id as string },
      data: { statusId: world.statuses['Terminé'] },
    })
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPL'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it("rend la forme compacte par défaut, avec le modèle d'adresse", async () => {
    const result = await call(client, 'jalon_list_tickets', {
      project: 'MCPL',
      sort: 'number',
      order: 'asc',
    })
    const data = result.structuredContent ?? {}

    expect(result.isError).toBeFalsy()
    expect(data['view']).toBe('compact')
    expect(data['urlTemplate']).toMatch(/\/t\/\{key\}$/)
    expect(textOf(result)).toContain('compact view')
    expect(data['items'][0]).toEqual({
      key: assignedKey,
      title: 'Ticket assigné',
      type: 'Tâche',
      status: 'À faire',
      category: 'todo',
      priority: 'medium',
      assignee: expect.any(String),
      parent: null,
      dueDate: null,
      updatedAt: expect.any(String),
    })
    expect(data['items'][0]).not.toHaveProperty('url')
  })

  it('rend la forme complète sur demande, et superpose les champs demandés', async () => {
    const full = await call(client, 'jalon_list_tickets', { project: 'MCPL', view: 'full' })
    const extra = await call(client, 'jalon_list_tickets', {
      project: 'MCPL',
      fields: ['assignee', 'url', 'version'],
      sort: 'number',
      order: 'asc',
    })

    expect(full.structuredContent?.['view']).toBe('full')
    expect(full.structuredContent?.['items'][0]).toHaveProperty('url')
    expect(full.structuredContent?.['items'][0]).toHaveProperty('reporter')
    expect(extra.structuredContent?.['items'][0]).toMatchObject({
      key: assignedKey,
      assignee: { id: world.member.id, kind: 'person' },
      url: expect.stringContaining(assignedKey),
      version: expect.any(Number),
    })
    expect(extra.structuredContent?.['items'][0]).not.toHaveProperty('description')
  })

  it('refuse `fields` avec la vue complète, un champ exclu et une clé inconnue', async () => {
    const withFull = await call(client, 'jalon_list_tickets', {
      view: 'full',
      fields: ['assignee'],
    })
    const description = await call(client, 'jalon_list_tickets', { fields: ['description'] })
    const unknown = await call(client, 'jalon_list_tickets', { inconnu: true })

    expect(withFull.isError).toBe(true)
    expect(withFull.structuredContent?.['error']).toMatchObject({ status: 400 })
    expect(description.isError).toBe(true)
    expect(unknown.isError).toBe(true)
  })

  it('filtre par nom et par catégorie de statut, et trie', async () => {
    const byName = await call(client, 'jalon_list_tickets', { project: 'MCPL', status: 'terminé' })
    const byCategory = await call(client, 'jalon_list_tickets', {
      project: 'MCPL',
      category: ['todo'],
      sort: 'number',
      order: 'desc',
    })

    expect(byName.structuredContent?.['items'].map((t: { key: string }) => t.key)).toEqual([
      doneKey,
    ])
    expect(byCategory.structuredContent?.['items'].map((t: { key: string }) => t.key)).toEqual([
      assignedKey,
    ])
  })

  it('la liste compacte pèse nettement moins que la complète pour les mêmes tickets', async () => {
    const compact = await call(client, 'jalon_list_tickets', { project: 'MCPL' })
    const full = await call(client, 'jalon_list_tickets', { project: 'MCPL', view: 'full' })
    const size = (result: { structuredContent?: unknown }): number =>
      JSON.stringify(result.structuredContent).length

    expect(size(compact)).toBeLessThan(size(full) / 2)
  })
})
