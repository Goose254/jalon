import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { rawPost } from '../support/mcp.js'
import {
  clearRateLimits,
  connectPerson,
  listenAsOrigin,
  purgeOAuth,
  register,
  resourceOf,
  tokenRequest,
} from '../support/oauth.js'
import { person, purgePeople } from '../support/people.js'
import type { Person } from '../support/people.js'
import { TEST_ENCRYPTION_KEY } from '../support/test-env.js'

const SUFFIX = '@oauthretry.example.com'
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
const RETRY_KEYS = 'jalon:oauth-refresh-retry:*'

describe('reprise d un échange de jeton de rafraîchissement, et limites du point d entrée des jetons', () => {
  let context: AccountsContext
  let config: Env
  let baseUrl: string
  let alice: Person
  let clientId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    config = context.app.get<Env>(APP_CONFIG)
    baseUrl = await listenAsOrigin(context)
    alice = await person(context, `alice${SUFFIX}`)
    clientId = await register(context)
  })

  beforeEach(async () => {
    await clearRateLimits(context)
    config.APP_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY
    config.TRUSTED_PROXY_HOPS = 0
  })

  afterAll(async () => {
    config.APP_ENCRYPTION_KEY = TEST_ENCRYPTION_KEY
    config.TRUSTED_PROXY_HOPS = 0
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX)
    await context.app.close()
  })

  const refresh = (value: string, client = clientId) =>
    tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: value,
      client_id: client,
      resource: resourceOf(baseUrl),
    })

  const mcpStatus = async (access: string): Promise<number> =>
    (await rawPost(context, { Authorization: `Bearer ${access}` }, TOOLS_LIST)).status

  const forgetRetries = async (): Promise<void> => {
    const keys = await context.valkey.client.keys(RETRY_KEYS)
    if (keys.length > 0) {
      await context.valkey.client.del(...keys)
    }
  }

  it('renouvelle le jeton à chaque usage ; un ancien jeton qui n est plus le précédent révoque tout', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const next = await refresh(tokens.refresh)
    const after = await refresh(next.body.refresh_token as string)

    expect(next.body.refresh_token).not.toBe(tokens.refresh)
    expect(next.body.scope).toBe('mcp:read')
    expect(after.status).toBe(200)
    expect((await refresh(tokens.refresh)).body).toEqual({ error: 'invalid_grant' })
    expect(await mcpStatus(after.body.access_token as string)).toBe(401)
    expect((await refresh(after.body.refresh_token as string)).body).toEqual({
      error: 'invalid_grant',
    })
  })

  it('limite les échanges réussis par client, pas les échecs envoyés en son nom', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    await clearRateLimits(context)
    // Une adresse par requête : seule la limite du client peut tomber.
    config.TRUSTED_PROXY_HOPS = 1
    let current = tokens.refresh
    const statuses: number[] = []
    for (let attempt = 0; attempt < 61; attempt += 1) {
      const response = await refresh(current).set(
        'X-Forwarded-For',
        `198.51.100.${String(attempt + 1)}`,
      )
      statuses.push(response.status)
      current = (response.body.refresh_token as string | undefined) ?? current
    }

    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true)
    expect(statuses[60]).toBe(429)
  })

  it('dans le délai, le même jeton rend la même paire, sans en créer une autre ni révoquer', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const first = await refresh(tokens.refresh)
    const rows = await context.prisma.oAuthToken.count()
    const again = await refresh(tokens.refresh)

    expect(first.status).toBe(200)
    expect(again.status).toBe(200)
    expect(again.body.access_token).toBe(first.body.access_token)
    expect(again.body.refresh_token).toBe(first.body.refresh_token)
    expect(again.body.expires_in).toBeLessThanOrEqual(first.body.expires_in as number)
    expect(await context.prisma.oAuthToken.count()).toBe(rows)
    expect(await mcpStatus(again.body.access_token as string)).toBe(200)
    expect((await refresh(again.body.refresh_token as string)).status).toBe(200)
  })

  it('garde la paire scellée, jamais en clair, et seulement le temps du délai', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const first = await refresh(tokens.refresh)
    const keys = await context.valkey.client.keys(RETRY_KEYS)
    const values = await Promise.all(keys.map((key) => context.valkey.client.get(key)))
    const ttls = await Promise.all(keys.map((key) => context.valkey.client.ttl(key)))

    expect(keys.length).toBeGreaterThan(0)
    expect(keys.some((key) => key.includes(tokens.refresh))).toBe(false)
    for (const value of values) {
      expect(value).not.toContain(first.body.access_token as string)
      expect(value).not.toContain(first.body.refresh_token as string)
    }
    expect(ttls.every((ttl) => ttl > 0 && ttl <= 30)).toBe(true)
  })

  it('après le délai, le même jeton révoque toute la connexion', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const first = await refresh(tokens.refresh)
    await forgetRetries()
    const late = await refresh(tokens.refresh)

    expect(late.body).toEqual({ error: 'invalid_grant' })
    expect(await mcpStatus(first.body.access_token as string)).toBe(401)
    expect((await refresh(first.body.refresh_token as string)).body).toEqual({
      error: 'invalid_grant',
    })
  })

  it("un autre client n'obtient pas la paire", async () => {
    const other = await register(context)
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    await refresh(tokens.refresh)
    const stolen = await refresh(tokens.refresh, other)

    expect(stolen.body).toEqual({ error: 'invalid_grant' })
    expect(stolen.body.access_token).toBeUndefined()
  })

  it('sans clé de chiffrement, rien n est gardé : tout second usage révoque', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    config.APP_ENCRYPTION_KEY = undefined
    const first = await refresh(tokens.refresh)
    const again = await refresh(tokens.refresh)

    expect(first.status).toBe(200)
    expect(again.body).toEqual({ error: 'invalid_grant' })
    expect(await mcpStatus(first.body.access_token as string)).toBe(401)
  })

  it('des échecs envoyés au nom d un client, d une autre adresse, ne le bloquent pas', async () => {
    config.TRUSTED_PROXY_HOPS = 1
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const statuses: number[] = []
    for (let index = 0; index < 70; index += 1) {
      const response = await tokenRequest(context, {
        grant_type: 'refresh_token',
        refresh_token: 'jlr_faux',
        client_id: clientId,
        resource: resourceOf(baseUrl),
      }).set('X-Forwarded-For', `198.51.100.${String((index % 50) + 1)}`)
      statuses.push(response.status)
    }
    const legitimate = await refresh(tokens.refresh).set('X-Forwarded-For', '203.0.113.7')

    expect(statuses.every((status) => status === 400)).toBe(true)
    expect(legitimate.status).toBe(200)
  })

  it("les échecs d'une même adresse finissent en 429, sans toucher au client", async () => {
    config.TRUSTED_PROXY_HOPS = 1
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const statuses: number[] = []
    for (let index = 0; index < 21; index += 1) {
      const response = await tokenRequest(context, {
        grant_type: 'refresh_token',
        refresh_token: 'jlr_faux',
        client_id: clientId,
        resource: resourceOf(baseUrl),
      }).set('X-Forwarded-For', '198.51.100.99')
      statuses.push(response.status)
    }
    const legitimate = await refresh(tokens.refresh).set('X-Forwarded-For', '203.0.113.8')

    expect(statuses.slice(0, 20).every((status) => status === 400)).toBe(true)
    expect(statuses[20]).toBe(429)
    expect(legitimate.status).toBe(200)
  })
})
