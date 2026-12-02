import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { MAX_CLIENTS } from '../../src/oauth/oauth.constants.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  clearRateLimits,
  connectPerson,
  listenAsOrigin,
  LOOPBACK_REDIRECT,
  purgeOAuth,
  seedConnection,
} from '../support/oauth.js'
import { person, purgePeople } from '../support/people.js'

const SUFFIX = '@oauthregister.example.com'

describe('inscription dynamique des clients, plafond et purge', () => {
  let context: AccountsContext
  let baseUrl: string

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
  })

  beforeEach(async () => {
    await clearRateLimits(context)
    await purgeOAuth(context)
    context.app.get<Env>(APP_CONFIG).MCP_PERSONAL_REDIRECT_HOSTS = []
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX)
    await context.app.close()
  })

  const registerRaw = (body: unknown): request.Test =>
    request(context.server())
      .post('/api/oauth/register')
      .send(body as object)

  it('inscrit un client public et ne rend que ce client, sans secret', async () => {
    context.app.get<Env>(APP_CONFIG).MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
    const response = await registerRaw({
      client_name: 'Mon assistant',
      redirect_uris: [LOOPBACK_REDIRECT, 'https://assistant.example.com/oauth/retour'],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      logo_uri: 'https://assistant.example.com/logo.png',
      software_id: 'ignoré',
    })

    expect(response.status).toBe(201)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(Object.keys(response.body).sort()).toEqual(
      [
        'client_id',
        'client_id_issued_at',
        'client_name',
        'grant_types',
        'redirect_uris',
        'response_types',
        'token_endpoint_auth_method',
      ].sort(),
    )
    expect(response.body).toMatchObject({
      client_name: 'Mon assistant',
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
    })
    expect(response.body.client_secret).toBeUndefined()
  })

  it('inscrit en client public un assistant hébergé qui demande une méthode à secret, sur un hôte permis', async () => {
    context.app.get<Env>(APP_CONFIG).MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
    const response = await registerRaw({
      client_name: 'Assistant',
      redirect_uris: ['https://assistant.example.com/api/mcp/auth_callback'],
      grant_types: ['authorization_code', 'refresh_token', 'urn:exemple:autre'],
      response_types: ['code', 'token'],
      token_endpoint_auth_method: 'client_secret_post',
      scope: 'portee-inconnue',
    })

    expect(response.status).toBe(201)
    expect(response.body).toMatchObject({
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    })
    expect(response.body.client_secret).toBeUndefined()
  })

  it("refuse le même assistant quand son hôte n'est pas permis", async () => {
    context.app.get<Env>(APP_CONFIG).MCP_PERSONAL_REDIRECT_HOSTS = []
    const response = await registerRaw({
      client_name: 'Assistant',
      redirect_uris: ['https://assistant.example.com/api/mcp/auth_callback'],
      token_endpoint_auth_method: 'client_secret_post',
    })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('invalid_redirect_uri')
  })

  it.each([
    ['sans adresse de retour', { redirect_uris: [] }, 'invalid_redirect_uri'],
    [
      'avec six adresses',
      { redirect_uris: Array(6).fill(LOOPBACK_REDIRECT) },
      'invalid_redirect_uri',
    ],
    [
      'en http hors de la boucle locale',
      { redirect_uris: ['http://assistant.example.com/cb'] },
      'invalid_redirect_uri',
    ],
    ['avec un autre schéma', { redirect_uris: ['cursor://callback'] }, 'invalid_redirect_uri'],
    ['avec javascript:', { redirect_uris: ['javascript:alert(1)'] }, 'invalid_redirect_uri'],
    [
      'avec un fragment',
      { redirect_uris: ['https://assistant.example.com/cb#x'] },
      'invalid_redirect_uri',
    ],
    [
      'avec des identifiants',
      { redirect_uris: ['https://moi:pass@assistant.example.com/cb'] },
      'invalid_redirect_uri',
    ],
    [
      'avec une adresse trop longue',
      { redirect_uris: [`https://assistant.example.com/${'a'.repeat(520)}`] },
      'invalid_redirect_uri',
    ],
    [
      'avec un autre type de demande',
      { grant_types: ['client_credentials'] },
      'invalid_client_metadata',
    ],
    ["sans code d'autorisation", { grant_types: ['refresh_token'] }, 'invalid_client_metadata'],
    ['avec un type de réponse implicite', { response_types: ['token'] }, 'invalid_client_metadata'],
    ['avec un nom trop long', { client_name: 'a'.repeat(101) }, 'invalid_client_metadata'],
    [
      'avec un caractère de contrôle dans le nom',
      { client_name: 'Nom‮ruoy' },
      'invalid_client_metadata',
    ],
    ['avec un corps trop grand', { contacts: ['x'.repeat(9000)] }, 'invalid_client_metadata'],
  ])('refuse une inscription %s', async (_label, override, error) => {
    const response = await registerRaw({ redirect_uris: [LOOPBACK_REDIRECT], ...override })

    expect(response.status).toBe(400)
    expect(response.body.error).toBe(error)
  })

  it("sans grant_types, le client n'a que le code : aucun jeton de rafraîchissement", async () => {
    const response = await registerRaw({ redirect_uris: [LOOPBACK_REDIRECT] })
    const who = await person(context, `sans-refresh${SUFFIX}`)
    const tokens = await connectPerson(
      context,
      baseUrl,
      who,
      { approve: true, access: 'read' },
      response.body.client_id as string,
    )

    expect(response.body.grant_types).toEqual(['authorization_code'])
    expect(tokens.refresh).toBeUndefined()
  })

  it('limite les inscriptions par adresse', async () => {
    const statuses: number[] = []
    for (let attempt = 0; attempt < 11; attempt += 1) {
      statuses.push((await registerRaw({ redirect_uris: [LOOPBACK_REDIRECT] })).status)
    }

    expect(statuses.slice(0, 10).every((status) => status === 201)).toBe(true)
    expect(statuses[10]).toBe(429)
  })

  it('au plafond, remplace le plus ancien client jamais servi, jamais un client qui a servi', async () => {
    const start = Date.now() - 3_600_000
    await context.prisma.oAuthClient.createMany({
      data: Array.from({ length: MAX_CLIENTS }, (_value, index) => ({
        clientId: `plafond-${String(index)}`,
        redirectUris: [LOOPBACK_REDIRECT],
        refreshAllowed: false,
        createdAt: new Date(start + index * 1000),
        // Le plus ancien a servi : il reste ; le suivant est le plus ancien des clients jamais servis.
        lastUsedAt: index === 0 ? new Date() : null,
      })),
    })
    const response = await registerRaw({ redirect_uris: [LOOPBACK_REDIRECT] })
    const left = await context.prisma.oAuthClient.findMany({
      where: { clientId: { in: ['plafond-0', 'plafond-1', 'plafond-2'] } },
      select: { clientId: true },
    })

    expect(response.status).toBe(201)
    expect(await context.prisma.oAuthClient.count()).toBe(MAX_CLIENTS)
    expect(left.map((client) => client.clientId).sort()).toEqual(['plafond-0', 'plafond-2'])
  })

  it('au plafond, refuse quand tous les clients ont déjà servi', async () => {
    await context.prisma.oAuthClient.createMany({
      data: Array.from({ length: MAX_CLIENTS }, (_value, index) => ({
        clientId: `servi-${String(index)}`,
        redirectUris: [LOOPBACK_REDIRECT],
        refreshAllowed: false,
        lastUsedAt: new Date(),
      })),
    })
    const response = await registerRaw({ redirect_uris: [LOOPBACK_REDIRECT] })

    expect(response.status).toBe(503)
    expect(response.body).toEqual({ error: 'temporarily_unavailable' })
  })

  it('la purge retire les clients jamais servis après une heure ou délaissés, jamais un client qui porte une connexion', async () => {
    const now = new Date()
    const old = new Date(now.getTime() - 61 * 60_000)
    const ancient = new Date(now.getTime() - 100 * 86_400_000)
    await context.prisma.oAuthClient.createMany({
      data: [
        {
          clientId: 'jamais-servi',
          redirectUris: [LOOPBACK_REDIRECT],
          refreshAllowed: false,
          createdAt: old,
        },
        {
          clientId: 'tout-neuf',
          redirectUris: [LOOPBACK_REDIRECT],
          refreshAllowed: false,
          createdAt: new Date(now.getTime() - 59 * 60_000),
        },
        {
          clientId: 'delaisse',
          redirectUris: [LOOPBACK_REDIRECT],
          refreshAllowed: false,
          createdAt: ancient,
          lastUsedAt: ancient,
        },
      ],
    })
    const who = await person(context, `purge${SUFFIX}`)
    const live = await seedConnection(context, who.id)
    const dead = await seedConnection(context, who.id, {
      expiresAt: new Date(now.getTime() - 1000),
    })
    await context.prisma.oAuthClient.updateMany({
      data: { createdAt: ancient, lastUsedAt: ancient },
      where: { connections: { some: {} } },
    })

    const result = await context.app.get(MaintenanceRunner).runJob('oauth.purge', now)
    const left = (await context.prisma.oAuthClient.findMany({ select: { clientId: true } })).map(
      (client) => client.clientId,
    )

    expect(result).toMatchObject({ status: 'ok' })
    expect(left).toContain('tout-neuf')
    expect(left).not.toContain('jamais-servi')
    expect(left).not.toContain('delaisse')
    expect(await context.prisma.oAuthConnection.count({ where: { id: live.id } })).toBe(1)
    expect(await context.prisma.oAuthConnection.count({ where: { id: dead.id } })).toBe(0)
    expect(left).toHaveLength(2)
  })
})
