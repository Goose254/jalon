import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearRateLimits, LOOPBACK_REDIRECT, purgeOAuth } from '../support/oauth.js'

describe("inscription des clients : adresses de retour permises, limites d'adresse et plafond horaire", () => {
  let context: AccountsContext
  let config: Env

  beforeAll(async () => {
    context = await createAccountsApp()
    config = context.app.get<Env>(APP_CONFIG)
  })

  beforeEach(async () => {
    await clearRateLimits(context)
    await purgeOAuth(context)
    config.MCP_PERSONAL_REDIRECT_HOSTS = []
    config.MCP_PERSONAL_REGISTRATIONS_PER_HOUR = 60
    config.TRUSTED_PROXY_HOPS = 0
  })

  afterAll(async () => {
    config.MCP_PERSONAL_REDIRECT_HOSTS = []
    config.MCP_PERSONAL_REGISTRATIONS_PER_HOUR = 60
    config.TRUSTED_PROXY_HOPS = 0
    await clearRateLimits(context)
    await purgeOAuth(context)
    await context.app.close()
  })

  const registerFrom = (body: object, address?: string): request.Test => {
    const test = request(context.server()).post('/api/oauth/register').send(body)

    return address === undefined ? test : test.set('X-Forwarded-For', address)
  }

  it('refuse par défaut toute adresse https, et accepte la boucle locale sur tout port', async () => {
    const https = await registerFrom({ redirect_uris: ['https://assistant.example.com/cb'] })
    const loopbacks = await registerFrom({
      redirect_uris: ['http://127.0.0.1:1/cb', 'http://[::1]:65535/cb', 'http://localhost/cb'],
    })
    const portZero = await registerFrom({ redirect_uris: ['http://127.0.0.1:0/cb'] })

    expect(https.status).toBe(400)
    expect(https.body.error).toBe('invalid_redirect_uri')
    expect(loopbacks.status).toBe(201)
    expect(portZero.body.error).toBe('invalid_redirect_uri')
  })

  it("n'accepte https que sur un hôte listé, exactement", async () => {
    config.MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
    const listed = await registerFrom({ redirect_uris: ['https://assistant.example.com/cb'] })
    const refused = await Promise.all(
      [
        'https://sub.assistant.example.com/cb',
        'https://assistant.example.com.attaquant.example/cb',
        'https://claude-ai.attaquant.example/cb',
      ].map((uri) => registerFrom({ redirect_uris: [LOOPBACK_REDIRECT, uri] })),
    )

    expect(listed.status).toBe(201)
    expect(refused.map((response) => response.body.error)).toEqual([
      'invalid_redirect_uri',
      'invalid_redirect_uri',
      'invalid_redirect_uri',
    ])
  })

  it('garde et rend la forme canonique des adresses de retour', async () => {
    config.MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
    const response = await registerFrom({
      redirect_uris: ['https://ASSISTANT.example.com:443/Retour', 'http://LOCALHOST:80/cb'],
    })
    const stored = await context.prisma.oAuthClient.findUnique({
      where: { clientId: response.body.client_id as string },
    })

    expect(response.body.redirect_uris).toEqual([
      'https://assistant.example.com/Retour',
      'http://localhost/cb',
    ])
    expect(stored?.redirectUris).toEqual(response.body.redirect_uris)
  })

  it.each([
    ['vide', ''],
    ['fait de blancs', '   '],
    ['entouré d espaces', ' Claude '],
    ['avec une lettre cyrillique', '\u0421laude'],
    ['fait de remplissage hangul', '\u3164\u3164'],
    ['avec un joint invisible', 'Cla\u2060ude'],
    ['avec une marque d ordre', 'Claude\u061c'],
    ['avec un trait d union conditionnel', 'Cla\u00adude'],
    ['avec une espace sans chasse', 'Claude\ufeff'],
    ['avec un caractère d étiquette', 'Claude\u{e0041}'],
    ['avec une marque combinante isolée', 'Claude\u0301\u0301'],
    ['avec un séparateur de ligne', 'Claude\u2028Code'],
    ['avec une espace braille', 'Claude\u2800'],
    ['avec un renversement bidirectionnel', 'Claude\u202e'],
    ['trop long', 'a'.repeat(101)],
  ])('refuse un nom %s', async (_label, name) => {
    const response = await registerFrom({ client_name: name, redirect_uris: [LOOPBACK_REDIRECT] })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('invalid_client_metadata')
  })

  it('accepte un nom latin accentué, avec chiffres et ponctuation courante', async () => {
    const response = await registerFrom({
      client_name: "L'assistant de Zoé (v2.1) - équipe Ça & Là",
      redirect_uris: [LOOPBACK_REDIRECT],
    })

    expect(response.status).toBe(201)
    expect(response.body.client_name).toBe("L'assistant de Zoé (v2.1) - équipe Ça & Là")
  })

  it('compte une adresse IPv6 par son /64, et une adresse IPv4 seule', async () => {
    config.TRUSTED_PROXY_HOPS = 1
    const statuses: number[] = []
    for (let index = 0; index < 11; index += 1) {
      const address = `2001:db8:7:9:${index.toString(16)}::${(index + 1).toString(16)}`
      statuses.push((await registerFrom({ redirect_uris: [LOOPBACK_REDIRECT] }, address)).status)
    }
    const otherPrefix = await registerFrom(
      { redirect_uris: [LOOPBACK_REDIRECT] },
      '2001:db8:7:a::1',
    )
    const ipv4 = await registerFrom({ redirect_uris: [LOOPBACK_REDIRECT] }, '203.0.113.20')

    expect(statuses.slice(0, 10).every((status) => status === 201)).toBe(true)
    expect(statuses[10]).toBe(429)
    expect(otherPrefix.status).toBe(201)
    expect(ipv4.status).toBe(201)
  })

  it('plafonne les inscriptions de toutes les adresses par heure, avec Retry-After', async () => {
    config.TRUSTED_PROXY_HOPS = 1
    config.MCP_PERSONAL_REGISTRATIONS_PER_HOUR = 3
    const responses: request.Response[] = []
    for (let index = 0; index < 4; index += 1) {
      responses.push(
        await registerFrom(
          { redirect_uris: [LOOPBACK_REDIRECT] },
          `198.51.100.${String(index + 1)}`,
        ),
      )
    }
    const refused = responses[3]

    expect(responses.slice(0, 3).map((response) => response.status)).toEqual([201, 201, 201])
    expect(refused?.status).toBe(429)
    expect(refused?.body).toEqual({ error: 'temporarily_unavailable' })
    expect(Number(refused?.headers['retry-after'])).toBeGreaterThan(0)
    expect(Number(refused?.headers['retry-after'])).toBeLessThanOrEqual(3600)
  })
})
