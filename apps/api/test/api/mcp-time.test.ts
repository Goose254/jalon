import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, textOf } from '../support/mcp.js'
import { listenAsOrigin, purgeOAuth, seedConnection } from '../support/oauth.js'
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

const SUFFIX = '@mcptime.example.test'
const OTHER_SUFFIX = '2@mcptime.example.test'

const todayIn = (timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const shift = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

describe("serveur MCP : temps d'un ticket", () => {
  let context: AccountsContext
  let world: TicketWorld
  let other: TicketWorld
  let client: Client
  let narrowed: Client
  let writer: Client
  let colleague: Client
  let elsewhere: Client
  let reader: Client
  let key = ''
  let otherKey = ''
  const today = todayIn('Europe/Paris')

  const log = (who: Client, args: Record<string, unknown>) =>
    call(who, 'jalon_log_time', { ticket: key, ...args })
  const entries = () =>
    context.prisma.workLog.count({ where: { issue: { projectId: world.projectId } } })

  beforeAll(async () => {
    context = await createAccountsApp()
    const baseUrl = await listenAsOrigin(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPH')
    other = await seedTicketWorld(context, OTHER_SUFFIX, 'MCPI')
    await send(context, world.admin, 'patch', world.base, { timeTrackingEnabled: true })
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-time')
    await grantToServiceAccount(context, account, 'project-member', { projectId: world.projectId })
    await grantToServiceAccount(context, account, 'project-member', { projectId: other.projectId })
    client = await connect(baseUrl, (await issueToken(context, admin.id, account)).token)
    narrowed = await connect(
      baseUrl,
      (await issueToken(context, admin.id, account, { permissions: ['project.read'] })).token,
    )
    writer = await connect(
      baseUrl,
      (await seedConnection(context, world.member.id, { access: 'write' })).access,
    )
    colleague = await connect(
      baseUrl,
      (await seedConnection(context, world.otherMember.id, { access: 'write' })).access,
    )
    elsewhere = await connect(
      baseUrl,
      (await seedConnection(context, other.member.id, { access: 'write' })).access,
    )
    reader = await connect(
      baseUrl,
      (await seedConnection(context, world.member.id, { access: 'read' })).access,
    )
    key = (await createIssue(context, world, world.lead, { title: 'Chronométré' })).body
      .key as string
    otherKey = (await createIssue(context, other, other.lead, { title: 'Sans suivi' })).body
      .key as string
  })

  afterAll(async () => {
    await Promise.all(
      [client, narrowed, writer, colleague, elsewhere, reader].map((who) => who.close()),
    )
    await purgeOAuth(context)
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPH'])
    await purgePeople(context, OTHER_SUFFIX, ['MCPI'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('saisit avec et sans jour, puis lit les sommes et ses seules saisies', async () => {
    const dated = await log(writer, {
      minutes: 30,
      workedOn: shift(today, -2),
      note: 'Analyse',
    })
    const undated = await log(writer, { minutes: 15 })
    const theirs = await log(colleague, { minutes: 20 })
    const result = await call(writer, 'jalon_get_ticket_time', { ticket: key })

    expect(dated.isError).toBeFalsy()
    expect(undated.structuredContent).toMatchObject({ ticket: key, minutes: 15, workedOn: today })
    expect(theirs.isError).toBeFalsy()
    expect(result.structuredContent).toMatchObject({
      scope: 'own',
      own: { estimateMinutes: null, loggedMinutes: 65, remainingMinutes: null },
      subtasks: null,
      total: { loggedMinutes: 65 },
      entries: [
        { workedOn: today, minutes: 15, note: null },
        {
          workedOn: shift(today, -2),
          minutes: 30,
          note: { origin: 'user_content', markdown: 'Analyse' },
        },
      ],
    })
    expect(textOf(result)).toContain('<<<user-content')
  })

  it("la même clé d'idempotence rend la première saisie", async () => {
    const before = await entries()
    const first = await log(writer, { minutes: 5, idempotencyKey: 'temps-1' })
    const again = await log(writer, { minutes: 5, idempotencyKey: 'temps-1' })

    expect(again.structuredContent).toEqual(first.structuredContent)
    expect(await entries()).toBe(before + 1)
  })

  it('refuse un jour à venir et un projet sans suivi du temps', async () => {
    const future = await log(writer, { minutes: 5, workedOn: shift(today, 2) })
    const disabled = [
      await call(elsewhere, 'jalon_log_time', { ticket: otherKey, minutes: 5 }),
      await call(elsewhere, 'jalon_log_time', { ticket: otherKey, minutes: 5, workedOn: today }),
      await call(elsewhere, 'jalon_get_ticket_time', { ticket: otherKey }),
    ]

    expect(future.structuredContent?.['error']).toMatchObject({
      status: 409,
      reason: 'time_date_future',
    })
    for (const result of disabled) {
      expect(result.structuredContent?.['error']).toMatchObject({
        status: 409,
        reason: 'time_tracking_disabled',
      })
    }
  })

  it('un compte de service ne saisit pas, même avec `issue.time.log`, mais lit le temps du ticket', async () => {
    const before = await entries()
    const refused = [
      await log(client, { minutes: 5 }),
      await log(client, { minutes: 5, workedOn: today, idempotencyKey: 'temps-compte' }),
      await call(client, 'jalon_log_time', { ticket: 'MCPH-9999', minutes: 5 }),
    ]
    const read = await call(client, 'jalon_get_ticket_time', { ticket: key })

    for (const result of refused) {
      expect(result.structuredContent?.['error']).toMatchObject({ status: 403 })
    }
    expect(await entries()).toBe(before)
    expect(read.structuredContent).toMatchObject({ scope: 'own', entries: [] })
  })

  it("sans `issue.time.log`, rien n'est écrit : jeton restreint et connexion en lecture seule", async () => {
    const before = await entries()

    for (const who of [narrowed, reader]) {
      const result = await log(who, { minutes: 5 })

      expect(result.structuredContent?.['error']).toMatchObject({ status: 403 })
    }
    expect(await entries()).toBe(before)
    expect((await call(reader, 'jalon_get_ticket_time', { ticket: key })).isError).toBeFalsy()
  })
})
