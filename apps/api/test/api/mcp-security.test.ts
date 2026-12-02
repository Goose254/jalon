import { createHash } from 'node:crypto'

import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { generateApiToken } from '../../src/service-accounts/tokens/api-token.format.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect, listen, MCP_PATH, rawPost } from '../support/mcp.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@mcpsecurity.example.test'
const UNAUTHENTICATED = {
  error: { status: 401, reason: 'unauthenticated', message: 'Authentication is required.' },
}
const sha = (value: string): string => createHash('sha256').update(value).digest('hex')

describe('serveur MCP : authentification, origine et limites', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let baseUrl: string
  let token: string
  let tokenId: string

  const bearer = (value: string): Record<string, string> => ({ Authorization: `Bearer ${value}` })

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listen(context)
    world = await seedTicketWorld(context, SUFFIX, 'MCPS')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'mcp-security')
    await grantToServiceAccount(context, account, 'project-member', { projectId: world.projectId })
    const issued = await issueToken(context, admin.id, account)
    token = issued.token
    tokenId = issued.id
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['MCPS'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('un appelant anonyme ne reçoit que le 401, avec le défi Bearer qui annonce la découverte et aucun détail', async () => {
    const response = await rawPost(context, {})

    expect(response.status).toBe(401)
    expect(response.body).toEqual(UNAUTHENTICATED)
    expect(response.headers['www-authenticate']).toBe(
      `Bearer realm="jalon-mcp", resource_metadata="${TEST_APP_ORIGIN}/.well-known/oauth-protected-resource/api/mcp", scope="mcp:read mcp:write"`,
    )
    expect(response.headers['mcp-session-id']).toBeUndefined()
  })

  it("un cookie de session n'authentifie jamais, même avec l'en-tête CSRF et l'origine du site", async () => {
    const cookie = world.admin.cookie
    const bare = await rawPost(context, { Cookie: cookie })
    const csrf = await rawPost(context, {
      Cookie: cookie,
      'X-Jalon-CSRF': '1',
      Origin: TEST_APP_ORIGIN,
    })

    expect([bare.status, csrf.status]).toEqual([401, 401])
    expect(csrf.body).toEqual(UNAUTHENTICATED)
    // Le cookie ne vaut rien à côté d'un jeton non plus : seul le jeton identifie.
    const both = await rawPost(context, { ...bearer(generateApiToken()), Cookie: cookie })
    expect(both.status).toBe(401)
  })

  it('un jeton mal formé, inconnu ou faux reçoit le même 401', async () => {
    for (const value of ['abc', `jln_${'a'.repeat(49)}`, generateApiToken()]) {
      const response = await rawPost(context, bearer(value))

      expect(response.status).toBe(401)
      expect(response.body).toEqual(UNAUTHENTICATED)
    }
    const basic = await rawPost(context, {
      Authorization: `Basic ${Buffer.from('a:b').toString('base64')}`,
    })
    expect(basic.status).toBe(401)
  })

  it("un jeton n'ouvre rien d'autre que /api/v1 et /api/mcp", async () => {
    const response = await request(context.server()).get('/api/projects').set(bearer(token))

    expect(response.status).toBe(401)
  })

  it("refuse une origine étrangère avant toute authentification, et laisse passer l'absence d'origine", async () => {
    const foreign = await rawPost(context, { ...bearer(token), Origin: 'https://evil.example.com' })
    const anonymousForeign = await rawPost(context, { Origin: 'https://evil.example.com' })
    const nullOrigin = await rawPost(context, { ...bearer(token), Origin: 'null' })
    const own = await rawPost(context, { ...bearer(token), Origin: TEST_APP_ORIGIN })
    const none = await rawPost(context, bearer(token))

    expect([foreign.status, anonymousForeign.status, nullOrigin.status]).toEqual([403, 403, 403])
    expect(own.status).toBe(200)
    expect(none.status).toBe(200)
  })

  it("GET et DELETE répondent 405 au porteur d'un jeton, 401 aux autres ; aucun flux ni session", async () => {
    for (const method of ['get', 'delete'] as const) {
      const allowed = await request(context.server())[method](MCP_PATH).set(bearer(token))
      const anonymous = await request(context.server())[method](MCP_PATH)

      expect(allowed.status).toBe(405)
      expect(allowed.headers['allow']).toBe('POST')
      expect(anonymous.status).toBe(401)
    }
  })

  it('refuse un lot de messages (chaque appel compte une fois) et une version de protocole inconnue', async () => {
    const batch = await rawPost(context, bearer(token), [
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    ])
    const version = await rawPost(context, {
      ...bearer(token),
      'MCP-Protocol-Version': '1999-01-01',
    })

    expect(batch.status).toBe(400)
    expect(version.status).toBe(400)
  })

  it('ne garde aucune session : aucun en-tête de session, et un message seul est servi sans initialisation', async () => {
    const response = await rawPost(context, bearer(token), {
      jsonrpc: '2.0',
      id: 7,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'raw', version: '1' },
      },
    })
    const list = await rawPost(context, bearer(token))

    expect(response.status).toBe(200)
    expect(response.headers['mcp-session-id']).toBeUndefined()
    expect(response.body.result.serverInfo.name).toBe('jalon')
    expect(list.body.result.tools.length).toBeGreaterThan(10)
  })

  it("compte chaque appel d'outil dans la limite du jeton, annonce les limites et refuse au-delà", async () => {
    const limited = await issueToken(context, admin.id, await accountOf(), { name: 'limite' })
    const client: Client = await connect(baseUrl, limited.token)
    const key = `jalon:rl:api-token:${sha(limited.id)}`
    await context.valkey.client.del(key)
    const before = Number((await context.valkey.client.get(key)) ?? 0)
    await call(client, 'jalon_whoami')
    await call(client, 'jalon_whoami')
    const after = Number(await context.valkey.client.get(key))
    await client.close()

    // Une requête HTTP par appel d'outil ; les trois autres comptent l'initialisation et la notification.
    expect(after - before).toBeGreaterThanOrEqual(2)

    await context.valkey.client.set(key, '600', 'EX', 60)
    const refused = await rawPost(context, bearer(limited.token))
    expect(refused.status).toBe(429)
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0)
    expect(refused.headers['ratelimit-remaining']).toBe('0')
    expect(refused.body).toMatchObject({ error: { status: 429, reason: 'rate_limited' } })
    expect((await rawPost(context, bearer(token))).status).toBe(200)
    void tokenId
  })

  const accountOf = async (): Promise<string> =>
    (await context.prisma.apiToken.findUniqueOrThrow({ where: { id: tokenId } })).serviceAccountId
})
