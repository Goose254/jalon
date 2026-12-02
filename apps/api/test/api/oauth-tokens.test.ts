import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { hashToken } from '../../src/crypto/token.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { rawPost } from '../support/mcp.js'
import {
  clearRateLimits,
  codeOf,
  connectPerson,
  decide,
  listenAsOrigin,
  LOOPBACK_REDIRECT,
  openRequest,
  purgeOAuth,
  register,
  resourceOf,
  tokenRequest,
} from '../support/oauth.js'
import { person, purgePeople } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@oauthtokens.example.com'
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

describe("point d'entrée des jetons et révocation par le client", () => {
  let context: AccountsContext
  let baseUrl: string
  let alice: Person
  let clientId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
    alice = await person(context, `alice${SUFFIX}`)
    clientId = await register(context)
  })

  beforeEach(async () => {
    await clearRateLimits(context)
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX)
    await context.app.close()
  })

  /** Une approbation en lecture : rend le code, le vérificateur et la redirection. */
  const approved = async (): Promise<{ code: string; verifier: string }> => {
    const opened = await openRequest(context, baseUrl, clientId)
    const decided = await decide(context, alice, opened.binder, opened.id, {
      approve: true,
      access: 'read',
    })

    return { code: codeOf(decided.body.redirect as string), verifier: opened.verifier }
  }

  const exchange = (code: string, verifier: string, extra: Record<string, string> = {}) =>
    tokenRequest(context, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      client_id: clientId,
      redirect_uri: LOOPBACK_REDIRECT,
      resource: resourceOf(baseUrl),
      ...extra,
    })

  const mcpStatus = async (token: string): Promise<number> =>
    (await rawPost(context, { Authorization: `Bearer ${token}` }, TOOLS_LIST)).status

  it('délivre les jetons sans mise en cache, avec la portée choisie', async () => {
    const { code, verifier } = await approved()
    const response = await exchange(code, verifier)

    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.body).toMatchObject({
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'mcp:read',
    })
    expect(Object.keys(response.body).sort()).toEqual(
      ['access_token', 'expires_in', 'refresh_token', 'scope', 'token_type'].sort(),
    )
    const stored = await context.prisma.oAuthToken.findMany({
      where: { tokenHash: { in: [hashToken(response.body.access_token as string)] } },
    })
    expect(stored).toHaveLength(1)
    expect(
      await context.prisma.oAuthToken.count({
        where: { tokenHash: response.body.access_token as string },
      }),
    ).toBe(0)
  })

  it.each([
    ['un mauvais vérificateur', { code_verifier: 'x'.repeat(43) }, 'invalid_grant'],
    ['un vérificateur mal formé', { code_verifier: 'court' }, 'invalid_grant'],
    ['une autre adresse de retour', { redirect_uri: 'http://127.0.0.1:1/x' }, 'invalid_grant'],
    ['un autre client', { client_id: 'autre' }, 'invalid_grant'],
    ['une autre ressource', { resource: 'https://autre.example.com/api/mcp' }, 'invalid_target'],
  ])('refuse un code présenté avec %s', async (_label, extra, error) => {
    const { code, verifier } = await approved()
    const response = await exchange(code, verifier, extra)

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error })
    expect(response.headers['cache-control']).toBe('no-store')
  })

  it('refuse un échange sans vérificateur ou sans ressource', async () => {
    const first = await approved()
    const noVerifier = await tokenRequest(context, {
      grant_type: 'authorization_code',
      code: first.code,
      client_id: clientId,
      resource: resourceOf(baseUrl),
    })
    const second = await approved()
    const noResource = await tokenRequest(context, {
      grant_type: 'authorization_code',
      code: second.code,
      code_verifier: second.verifier,
      client_id: clientId,
    })

    expect(noVerifier.body).toEqual({ error: 'invalid_request' })
    expect(noResource.body).toEqual({ error: 'invalid_target' })
  })

  it('refuse un secret de client, en en-tête ou dans le formulaire, et tout autre type de demande', async () => {
    const { code, verifier } = await approved()
    const basic = await exchange(code, verifier).set(
      'Authorization',
      `Basic ${Buffer.from(`${clientId}:secret`).toString('base64')}`,
    )
    const posted = await exchange(code, verifier, { client_secret: 'secret' })
    const credentials = await tokenRequest(context, { grant_type: 'client_credentials' })
    const json = await request(context.server())
      .post('/api/oauth/token')
      .send({ grant_type: 'authorization_code' })

    expect(basic.body).toEqual({ error: 'invalid_client' })
    expect(posted.body).toEqual({ error: 'invalid_client' })
    expect(credentials.body).toEqual({ error: 'unsupported_grant_type' })
    expect(json.body).toEqual({ error: 'invalid_request' })
  })

  it("un code rejoué est refusé et révoque la connexion qu'il a ouverte", async () => {
    const { code, verifier } = await approved()
    const first = await exchange(code, verifier)
    const again = await exchange(code, verifier)

    expect(first.status).toBe(200)
    expect(again.body).toEqual({ error: 'invalid_grant' })
    expect(await mcpStatus(first.body.access_token as string)).toBe(401)
    const audit = await context.prisma.auditEvent.findFirst({
      where: {
        action: 'oauth.connection.revoke',
        targetId: alice.id,
        data: { path: ['reason'], equals: 'code_replay' },
      },
    })
    expect(audit).not.toBeNull()
  })

  it('un code expiré est refusé', async () => {
    const { code, verifier } = await approved()
    await context.valkey.client.pexpire(`jalon:oauth-code:${hashToken(code)}`, 1)
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect((await exchange(code, verifier)).body).toEqual({ error: 'invalid_grant' })
  })

  it('refuse un rafraîchissement pour un autre client ou une autre ressource', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const otherClient = await tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh,
      client_id: 'autre',
      resource: resourceOf(baseUrl),
    })
    const otherResource = await tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh,
      client_id: clientId,
      resource: 'https://autre.example.com/api/mcp',
    })

    expect(otherClient.body).toEqual({ error: 'invalid_grant' })
    expect(otherResource.body).toEqual({ error: 'invalid_target' })
  })

  it("un jeton d'accès échu, une connexion échue, puis la durée de vie absolue : plus rien ne passe", async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    await context.prisma.oAuthToken.updateMany({
      where: { tokenHash: hashToken(tokens.access) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    expect(await mcpStatus(tokens.access)).toBe(401)

    const renewed = await tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh,
      client_id: clientId,
      resource: resourceOf(baseUrl),
    })
    expect(await mcpStatus(renewed.body.access_token as string)).toBe(200)

    const token = await context.prisma.oAuthToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(renewed.body.access_token as string) },
    })
    const connection = await context.prisma.oAuthConnection.findUniqueOrThrow({
      where: { id: token.connectionId },
    })
    const days = (connection.expiresAt.getTime() - connection.createdAt.getTime()) / 86_400_000
    expect(Math.round(days)).toBe(90)
    await context.prisma.oAuthConnection.update({
      where: { id: token.connectionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    expect(await mcpStatus(renewed.body.access_token as string)).toBe(401)
    const late = await tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: renewed.body.refresh_token as string,
      client_id: clientId,
      resource: resourceOf(baseUrl),
    })
    expect(late.body).toEqual({ error: 'invalid_grant' })
  })

  it('un jeton délivré pour une autre ressource est refusé par le serveur MCP', async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const token = await context.prisma.oAuthToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(tokens.access) },
    })
    await context.prisma.oAuthConnection.update({
      where: { id: token.connectionId },
      data: { resource: 'https://autre.example.com/api/mcp' },
    })

    expect(await mcpStatus(tokens.access)).toBe(401)
  })

  it("la révocation par le client coupe toute la connexion ; un jeton inconnu ou d'un autre client répond 200 sans effet", async () => {
    const tokens = await connectPerson(
      context,
      baseUrl,
      alice,
      { approve: true, access: 'read' },
      clientId,
    )
    const revoke = (token: string, client: string) =>
      request(context.server())
        .post('/api/oauth/revoke')
        .type('form')
        .send({ token, client_id: client })
    const wrongClient = await revoke(tokens.refresh, 'autre')
    expect(wrongClient.status).toBe(200)
    expect(await mcpStatus(tokens.access)).toBe(200)

    const unknown = await revoke(`jlr_${'a'.repeat(49)}`, clientId)
    const real = await revoke(tokens.refresh, clientId)

    expect([unknown.status, real.status]).toEqual([200, 200])
    expect(real.headers['cache-control']).toBe('no-store')
    expect(await mcpStatus(tokens.access)).toBe(401)
  })
})
