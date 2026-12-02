import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  authorize,
  clearRateLimits,
  listenAsOrigin,
  LOOPBACK_REDIRECT,
  pkce,
  purgeOAuth,
  register,
} from '../support/oauth.js'

const HOSTED = 'https://assistant.example.com/retour'

describe("demande d'autorisation : quelles fautes repartent vers le client", () => {
  let context: AccountsContext
  let config: Env
  let baseUrl: string
  let clientId: string
  let hostedId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    config = context.app.get<Env>(APP_CONFIG)
    baseUrl = await listenAsOrigin(context)
    clientId = await register(context)
    config.MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
    hostedId = await register(context, { redirect_uris: [HOSTED] })
  })

  beforeEach(async () => {
    await clearRateLimits(context)
    config.MCP_PERSONAL_REDIRECT_HOSTS = ['assistant.example.com']
  })

  afterAll(async () => {
    config.MCP_PERSONAL_REDIRECT_HOSTS = []
    await purgeOAuth(context)
    await context.app.close()
  })

  const errorPage = (): string => `${baseUrl}/assistant/autoriser?erreur=demande`

  /** Une demande valable, sauf ce que `change` remplace ; une valeur `undefined` retire le paramètre. */
  const ask = (change: Record<string, string | undefined>): Promise<request.Response> =>
    authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: pkce().challenge,
      ...change,
    })

  it.each([
    ['client absent', { client_id: undefined }],
    ['client inconnu', { client_id: '00000000-0000-4000-8000-000000000000' }],
    ['client trop long', { client_id: 'x'.repeat(101) }],
    ['adresse de retour absente', { redirect_uri: undefined }],
    ['adresse de retour non inscrite', { redirect_uri: 'https://attaquant.example.com/cb' }],
    ['adresse de retour au port 0', { redirect_uri: 'http://127.0.0.1:0/callback' }],
    ['type de réponse absent', { response_type: undefined }],
    ['type de réponse token', { response_type: 'token' }],
    ['type de réponse vide', { response_type: '' }],
    ['type de réponse absent et state mal formé', { response_type: undefined, state: 'é' }],
  ])('%s : la page de Jalon, jamais le client', async (_label, change) => {
    const response = await ask(change)

    expect(response.status).toBe(302)
    expect(response.headers['location']).toBe(errorPage())
    expect(response.headers['set-cookie']).toBeUndefined()
  })

  it('un paramètre répété avant la validation mène aussi à la page de Jalon', async () => {
    const { challenge } = pkce()
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: LOOPBACK_REDIRECT,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      resource: `${baseUrl}/api/mcp`,
    })
    query.append('response_type', 'code')
    query.append('response_type', 'code')
    const response = await request(context.server()).get(`/api/oauth/authorize?${query.toString()}`)

    expect(response.headers['location']).toBe(errorPage())
  })

  it("une adresse https dont l'hôte n'est plus permis mène à la page de Jalon", async () => {
    config.MCP_PERSONAL_REDIRECT_HOSTS = []
    const response = await ask({ client_id: hostedId, redirect_uri: HOSTED })

    expect(response.headers['location']).toBe(errorPage())
  })

  it.each([
    ['state mal formé', { state: 'é' }, 'invalid_request', null],
    ['défi absent', { code_challenge: undefined }, 'invalid_request', 'etat-42'],
    ['méthode plain', { code_challenge_method: 'plain' }, 'invalid_request', 'etat-42'],
    ['ressource absente', { resource: undefined }, 'invalid_target', 'etat-42'],
    ['portée trop longue', { scope: 'm'.repeat(1001) }, 'invalid_scope', 'etat-42'],
  ])(
    '%s, une fois client, retour et type établis : l erreur OAuth au client',
    async (_label, change, error, state) => {
      const response = await ask(change)
      const back = new URL(response.headers['location'] as string)

      expect(back.origin + back.pathname).toBe(LOOPBACK_REDIRECT)
      expect(back.searchParams.get('error')).toBe(error)
      expect(back.searchParams.get('state')).toBe(state)
      expect(back.searchParams.get('iss')).toBe(baseUrl)
    },
  )

  it('une adresse https permise reçoit les fautes qui suivent la validation', async () => {
    const response = await ask({ client_id: hostedId, redirect_uri: HOSTED, resource: undefined })

    expect(response.headers['location']).toBe(
      `${HOSTED}?error=invalid_target&state=etat-42&iss=${encodeURIComponent(baseUrl)}`,
    )
  })

  it('une demande trop fréquente reçoit un 429 JSON, sans redirection', async () => {
    let last: request.Response | undefined
    for (let index = 0; index < 31; index += 1) {
      last = await ask({})
    }

    expect(last?.status).toBe(429)
    expect(last?.headers['location']).toBeUndefined()
  })
})
