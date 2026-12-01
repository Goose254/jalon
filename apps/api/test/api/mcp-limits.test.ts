import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { rawPost } from '../support/mcp.js'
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

const SUFFIX = '@mcplimits.example.test'

describe('serveur MCP : bornes de taille', () => {
  let context: AccountsContext
  let world: TicketWorld
  let token = ''

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'MCPL')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-limits')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    token = (await issueToken(context, admin.id, account)).token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPL'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('refuse un corps trop gros avec une erreur uniforme, jeton ou non', async () => {
    const big = {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'jalon_add_comment', arguments: { body: 'x'.repeat(150_000) } },
    }
    const withToken = await rawPost(context, { Authorization: `Bearer ${token}` }, big)
    const anonymous = await rawPost(context, {}, big)

    expect(withToken.status).toBe(413)
    expect(anonymous.status).toBe(413)
    expect(JSON.stringify(withToken.body)).not.toContain('stack')
  })
})
