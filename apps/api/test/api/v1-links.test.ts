import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, listen } from '../support/mcp.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1links.example.test'
const OTHER = '@v1links-b.example.test'

describe('API publique et MCP : liens entre tickets, tickets archivés, recherche par numéro', () => {
  let context: AccountsContext
  let a: TicketWorld
  let b: TicketWorld
  let token: string
  let client: Client

  beforeAll(async () => {
    context = await createAccountsApp()
    a = await seedTicketWorld(context, SUFFIX, 'VLA')
    b = await seedTicketWorld(context, OTHER, 'VLB')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'links')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: a.projectId })
    token = (await issueToken(context, admin.id, account)).token
    client = await connect(await listen(context), token)
    for (const world of [a, b]) {
      for (let index = 1; index <= 3; index += 1) {
        await createIssue(context, world, world.admin, { title: `Ticket ${String(index)}` })
      }
    }
  })

  afterAll(async () => {
    await client.close()
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['VLA'])
    await purgePeople(context, OTHER, ['VLB'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('crée, liste et supprime un lien par /api/v1, avec le service des écrans', async () => {
    const created = await v1(context, 'post', '/tickets/VLA-1/links', token).send({
      type: 'blocks',
      targetKey: 'VLA-2',
    })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      type: 'blocks',
      relation: 'blocks',
      ticket: { key: 'VLA-2' },
    })
    expect(
      (
        await v1(context, 'post', '/tickets/VLA-1/links', token).send({
          type: 'blocks',
          targetKey: 'VLA-2',
        })
      ).body.error.reason,
    ).toBe('link_exists')
    const mine = await v1(context, 'get', '/tickets/VLA-1/links', token)
    const theirs = await v1(context, 'get', '/tickets/VLA-2/links', token)
    expect(mine.body.items).toHaveLength(1)
    expect(theirs.body.items[0]).toMatchObject({ relation: 'blocked_by', ticket: { key: 'VLA-1' } })
    expect(
      (
        await v1(context, 'post', '/tickets/VLA-1/links', token).send({
          type: 'inconnu',
          targetKey: 'VLA-3',
        })
      ).status,
    ).toBe(400)

    const removed = await v1(
      context,
      'delete',
      `/tickets/VLA-1/links/${created.body.id as string}`,
      token,
    )

    expect(removed.status).toBe(204)
    expect((await v1(context, 'get', '/tickets/VLA-1/links', token)).body.items).toEqual([])
    expect(
      (await v1(context, 'delete', `/tickets/VLA-1/links/${created.body.id as string}`, token))
        .status,
    ).toBe(404)
  })

  it('refuse un ticket visé dans un projet illisible comme un ticket inconnu, et un ticket source archivé', async () => {
    const hidden = await v1(context, 'post', '/tickets/VLA-1/links', token).send({
      type: 'relates',
      targetKey: 'VLB-1',
    })
    const unknown = await v1(context, 'post', '/tickets/VLA-1/links', token).send({
      type: 'relates',
      targetKey: 'VLA-99',
    })

    expect(hidden.status).toBe(400)
    expect(hidden.body).toEqual(unknown.body)
    expect((await v1(context, 'get', '/tickets/VLB-1/links', token)).status).toBe(404)
    await context.prisma.issue.updateMany({
      where: { projectId: a.projectId, number: 3 },
      data: { archivedAt: new Date() },
    })
    const archived = await v1(context, 'post', '/tickets/VLA-3/links', token).send({
      type: 'relates',
      targetKey: 'VLA-1',
    })
    expect(archived.status).toBe(409)
    expect(archived.body.error.reason).toBe('issue_archived')
  })

  it("/api/v1 exclut les tickets archivés par défaut, les rend sur demande, et un ticket lu dit qu'il l'est", async () => {
    const keys = async (query: string): Promise<string[]> =>
      (
        (await v1(context, 'get', `/tickets?project=VLA${query}`, token)).body.items as {
          key: string
        }[]
      )
        .map((item) => item.key)
        .sort()

    expect(await keys('')).toEqual(['VLA-1', 'VLA-2'])
    expect(await keys('&archived=only')).toEqual(['VLA-3'])
    expect(await keys('&archived=all')).toEqual(['VLA-1', 'VLA-2', 'VLA-3'])
    expect((await v1(context, 'get', '/tickets?archived=non', token)).status).toBe(400)
    const read = await v1(context, 'get', '/tickets/VLA-3', token)
    expect(read.body.archivedAt).toMatch(/^\d{4}-/)
  })

  it("/api/v1 cherche par numéro : les tickets qui le portent d'abord, archivés marqués, contexte du projet en tête", async () => {
    const keys = async (query: string): Promise<string[]> =>
      (
        (await v1(context, 'get', `/search?kind=issue&q=${encodeURIComponent(query)}`, token)).body
          .items as { key: string }[]
      ).map((item) => item.key)

    expect(await keys('3')).toEqual(['VLA-3'])
    expect(await keys('vla 2')).toEqual(['VLA-2'])
    const archived = await v1(context, 'get', '/search?kind=issue&q=3', token)
    expect(archived.body.items[0]).toMatchObject({ key: 'VLA-3', archived: true })
    expect(await keys('VLB-1')).toEqual([])
    const context1 = await v1(
      context,
      'get',
      `/search?kind=issue&q=1&context=${a.projectId}`,
      token,
    )
    expect(context1.body.items[0].key).toBe('VLA-1')
  })

  it("l'outil MCP jalon_link_tickets relie deux tickets comme une écriture, et jalon_get_ticket montre les liens", async () => {
    const tools = (await client.listTools()).tools
    const tool = tools.find((entry) => entry.name === 'jalon_link_tickets')
    expect(tool?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    })

    const linked = await call(client, 'jalon_link_tickets', {
      ticket: 'VLA-1',
      target: 'VLA-2',
      type: 'duplicates',
    })
    const again = await call(client, 'jalon_link_tickets', {
      ticket: 'VLA-1',
      target: 'VLA-2',
      type: 'duplicates',
    })
    const hidden = await call(client, 'jalon_link_tickets', {
      ticket: 'VLA-1',
      target: 'VLB-1',
      type: 'relates',
    })
    const read = await call(client, 'jalon_get_ticket', { ticket: 'VLA-1' })

    expect(linked.isError).not.toBe(true)
    expect(linked.structuredContent).toMatchObject({
      relation: 'duplicates',
      ticket: { key: 'VLA-2' },
      source: 'VLA-1',
    })
    expect(again.isError).toBe(true)
    expect(hidden.isError).toBe(true)
    expect(read.structuredContent?.['links']).toHaveLength(1)
    expect(JSON.stringify(read.content)).toContain('duplicates VLA-2')
  })

  it('MCP : la liste exclut les archivés par défaut, la lecture dit archivé, la recherche trouve par numéro', async () => {
    const listed = await call(client, 'jalon_list_tickets', { project: 'VLA' })
    const all = await call(client, 'jalon_list_tickets', { project: 'VLA', archived: 'all' })
    const read = await call(client, 'jalon_get_ticket', { ticket: 'VLA-3' })
    const search = await call(client, 'jalon_search', { q: '3', kind: 'issue' })

    expect(
      (listed.structuredContent?.['items'] as { key: string }[]).map((item) => item.key).sort(),
    ).toEqual(['VLA-1', 'VLA-2'])
    expect(all.structuredContent?.['items']).toHaveLength(3)
    expect(read.structuredContent?.['archivedAt']).not.toBeNull()
    expect(JSON.stringify(read.content)).toContain('Archived')
    expect(
      (search.structuredContent?.['items'] as { key: string; archived: boolean }[])[0],
    ).toMatchObject({ key: 'VLA-3', archived: true })
  })
})
