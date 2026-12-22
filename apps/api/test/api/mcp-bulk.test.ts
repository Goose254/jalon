import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, listen, textOf } from '../support/mcp.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import { history } from '../support/planning.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { createIssue, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcpbulk.example.test'
const OTHER_SUFFIX = '2@mcpbulk.example.test'

describe('serveur MCP : modification de tickets en lot', () => {
  let context: AccountsContext
  let world: TicketWorld
  let other: TicketWorld
  let client: Client
  let readOnly: Client
  let accountId = ''
  const keys: string[] = []
  let otherKey = ''

  const read = async (key: string) =>
    (await send(context, world.lead, 'get', `${world.base}/issues/${key.split('-')[1]}`)).body
  const results = (result: Awaited<ReturnType<typeof call>>) =>
    (
      result.structuredContent?.['results'] as {
        key: string
        status: string
        reason: string | null
      }[]
    ).map((entry) => [entry.key, entry.status, entry.reason])

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPB')
    other = await seedTicketWorld(context, OTHER_SUFFIX, 'MCPC')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    accountId = await seedServiceAccount(context, admin.id, 'mcp-bulk')
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: world.projectId })
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: other.projectId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, accountId)).token)
    readOnly = await connect(
      baseUrl,
      (await issueToken(context, admin.id, accountId, { permissions: ['project.read'] })).token,
    )
    for (const title of ['Un', 'Deux', 'Trois', 'Quatre']) {
      keys.push((await createIssue(context, world, world.lead, { title })).body.key as string)
    }
    otherKey = (await createIssue(context, other, other.lead, { title: 'Ailleurs' })).body
      .key as string
    await context.prisma.issue.updateMany({
      where: { projectId: world.projectId, number: 3 },
      data: { statusId: world.statuses['En cours'] },
    })
    await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
  })

  afterAll(async () => {
    await Promise.all([client.close(), readOnly.close()])
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPB'])
    await purgePeople(context, OTHER_SUFFIX, ['MCPC'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('change le statut par son nom : fait, inchangé, introuvable, dans l ordre de la saisie', async () => {
    const result = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0], keys[1], keys[2], 'MCPB-99', keys[0]],
      status: 'en cours',
    })

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent).toMatchObject({
      dryRun: false,
      summary: { done: 2, skipped: 2, failed: 0 },
    })
    expect(results(result)).toEqual([
      [keys[0], 'done', null],
      [keys[1], 'done', null],
      [keys[2], 'skipped', 'unchanged'],
      ['MCPB-99', 'skipped', 'not_found'],
    ])
    expect(textOf(result)).toBe(
      [
        'Bulk status on 4 ticket(s): 2 done, 2 skipped, 0 failed.',
        `- ${keys[2]} skipped: unchanged`,
        '- MCPB-99 skipped: not_found',
      ].join('\n'),
    )
    expect((await read(keys[0] as string)).status.name).toBe('En cours')
  })

  it("un statut inconnu ignore les tickets du projet, et l'historique nomme le compte de service", async () => {
    const unknown = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[3]],
      status: 'Nulle part',
    })

    expect(results(unknown)).toEqual([[keys[3], 'skipped', 'unknown_status']])
    expect(
      (await history(context, world, 1)).some(
        (row) =>
          row.field === 'status' && (row as { actor?: { id: string } }).actor?.id === accountId,
      ),
    ).toBe(true)
  })

  it('ajoute puis retire des étiquettes', async () => {
    const added = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0], keys[1]],
      addLabels: ['alpha', 'beta'],
    })
    const again = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0]],
      addLabels: ['alpha'],
    })
    const removed = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0], keys[1]],
      removeLabels: ['alpha'],
    })

    expect(added.structuredContent?.['summary']).toEqual({ done: 2, skipped: 0, failed: 0 })
    expect(results(again)).toEqual([[keys[0], 'skipped', 'unchanged']])
    expect(removed.structuredContent?.['summary']).toMatchObject({ done: 2 })
    expect((await read(keys[0] as string)).labels).toEqual(['beta'])
  })

  it('assigne et désassigne, change la priorité', async () => {
    const assigned = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0], keys[1]],
      assigneeId: world.member.id,
    })
    const priority = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0], keys[1]],
      priority: 'high',
    })
    const cleared = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[1]],
      assigneeId: null,
    })

    expect(assigned.structuredContent?.['summary']).toMatchObject({ done: 2 })
    expect(priority.structuredContent?.['summary']).toMatchObject({ done: 2 })
    expect(cleared.structuredContent?.['summary']).toMatchObject({ done: 1 })
    expect((await read(keys[0] as string)).assignee.id).toBe(world.member.id)
    expect((await read(keys[1] as string)).assignee).toBeNull()
    expect((await read(keys[0] as string)).priority).toBe('high')
  })

  it('pose une version par son nom, refuse un nom inconnu sans écrire', async () => {
    const set = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[0]],
      fixVersion: 'V1',
    })
    const unknown = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[1]],
      fixVersion: 'v9',
    })

    expect(set.structuredContent?.['summary']).toMatchObject({ done: 1 })
    expect((await read(keys[0] as string)).fixVersion.name).toBe('v1')
    expect(results(unknown)).toEqual([[keys[1], 'skipped', 'unknown_version']])
    expect((await read(keys[1] as string)).fixVersion).toBeNull()
  })

  it("`dryRun` avec un statut n'écrit rien", async () => {
    const result = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[3]],
      status: 'En cours',
      dryRun: true,
    })

    expect(result.structuredContent).toMatchObject({ dryRun: true, summary: { done: 1 } })
    expect(textOf(result)).toContain('ticket(s), dry run:')
    expect((await read(keys[3] as string)).status.name).toBe('À faire')
  })

  it('refuse une saisie sans changement, avec plusieurs, ou avec des options sans statut', async () => {
    const refused = [
      { tickets: [keys[0]] },
      { tickets: [keys[0]], status: 'En cours', priority: 'high' },
      { tickets: [keys[0]], addLabels: ['a'], removeLabels: ['b'], priority: 'high' },
      { tickets: [keys[0]], priority: 'high', dryRun: true },
      { tickets: [keys[0]], priority: 'high', confirmSubtasks: true },
      {
        tickets: Array.from({ length: 51 }, (_, index) => `MCPB-${String(index + 1)}`),
        status: 'En cours',
      },
      { tickets: [], status: 'En cours' },
    ]

    for (const args of refused) {
      const result = await call(client, 'jalon_bulk_update_tickets', args)

      expect(result.isError).toBe(true)
    }
    expect(
      (await call(client, 'jalon_bulk_update_tickets', refused[0] as Record<string, unknown>))
        .structuredContent?.['error'],
    ).toMatchObject({ status: 400, reason: 'invalid_request' })
  })

  it('change des tickets de deux projets en un appel, un nom inconnu dans l un ignore celui-là', async () => {
    const status = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[3], otherKey],
      status: 'En cours',
    })
    const version = await call(client, 'jalon_bulk_update_tickets', {
      tickets: [keys[2], otherKey],
      fixVersion: 'v1',
    })

    expect(results(status)).toEqual([
      [keys[3], 'done', null],
      [otherKey, 'done', null],
    ])
    expect(results(version)).toEqual([
      [keys[2], 'done', null],
      [otherKey, 'skipped', 'unknown_version'],
    ])
  })

  it('un jeton en lecture seule voit chaque ticket refusé, rien n est écrit', async () => {
    const result = await call(readOnly, 'jalon_bulk_update_tickets', {
      tickets: [keys[1], keys[3]],
      priority: 'highest',
    })

    expect(result.isError).toBeFalsy()
    expect(result.structuredContent?.['summary']).toEqual({ done: 0, skipped: 2, failed: 0 })
    expect(results(result)).toEqual([
      [keys[1], 'skipped', 'forbidden'],
      [keys[3], 'skipped', 'forbidden'],
    ])
    expect((await read(keys[1] as string)).priority).toBe('high')
  })

  it("l'historique d'un ticket changé nomme le compte de service", async () => {
    const changes = (await history(context, world, 2)) as {
      field: string
      actor?: { id: string } | null
    }[]

    expect(changes.find((row) => row.field === 'priority')?.actor?.id).toBe(accountId)
  })
})
