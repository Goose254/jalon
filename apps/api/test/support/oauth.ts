import { createHash, randomBytes } from 'node:crypto'

import request from 'supertest'
import type { Response } from 'supertest'

import type { AccountsContext } from './accounts.js'
import { call } from './admin.js'
import { listen } from './mcp.js'
import type { Person } from './people.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import type { Env } from '../../src/config/env.js'
import { hashToken } from '../../src/crypto/token.js'
import { ConnectionRepo } from '../../src/oauth/connection.repo.js'
import { ACCESS_TOKEN, REFRESH_TOKEN } from '../../src/oauth/oauth-token.format.js'
import type { ConnectionAccess, ConnectionLimits } from '../../src/oauth/oauth.types.js'

export const LOOPBACK_REDIRECT = 'http://127.0.0.1:8765/callback'

/**
 * Fait écouter l'application et prend son adresse pour origine : le client du SDK suit les adresses des documents de
 * découverte, qui doivent donc mener à cette application.
 */
export const listenAsOrigin = async (context: AccountsContext): Promise<string> => {
  const baseUrl = await listen(context)
  context.app.get<Env>(APP_CONFIG).APP_ORIGIN = baseUrl
  context.origin = baseUrl

  return baseUrl
}

export const resourceOf = (baseUrl: string): string => `${baseUrl}/api/mcp`

/** Un vérificateur PKCE et son défi S256. */
export const pkce = (): { verifier: string; challenge: string } => {
  const verifier = randomBytes(32).toString('base64url')

  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

/** Inscrit un client public ; rend son identifiant. */
export const register = async (
  context: AccountsContext,
  body: Record<string, unknown> = {},
): Promise<string> => {
  const response = await request(context.server())
    .post('/api/oauth/register')
    .send({
      client_name: 'Assistant de test',
      redirect_uris: [LOOPBACK_REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_method: 'none',
      ...body,
    })
  if (response.status !== 201) {
    throw new Error(`Inscription refusée : ${response.status} ${JSON.stringify(response.body)}`)
  }

  return response.body.client_id as string
}

export type AuthorizeParams = Record<string, string | undefined>

/** La demande d'autorisation, avec les valeurs valables par défaut ; `binder` est le témoin d'un navigateur. */
export const authorize = (
  context: AccountsContext,
  baseUrl: string,
  params: AuthorizeParams,
  binder?: string,
): request.Test => {
  const query = new URLSearchParams()
  const all: AuthorizeParams = {
    response_type: 'code',
    redirect_uri: LOOPBACK_REDIRECT,
    code_challenge_method: 'S256',
    resource: resourceOf(baseUrl),
    state: 'etat-42',
    ...params,
  }
  for (const [name, value] of Object.entries(all)) {
    if (value !== undefined) {
      query.set(name, value)
    }
  }
  const test = request(context.server()).get(`/api/oauth/authorize?${query.toString()}`)

  return binder === undefined ? test : test.set('Cookie', binder)
}

/** Le témoin du navigateur posé par la réponse (`nom=valeur`). */
export const binderOf = (response: Response): string => {
  const raw = response.headers['set-cookie'] as unknown as string[] | undefined
  const cookie = (raw ?? []).find((value) => value.startsWith('jalon_sid_oauth='))
  if (cookie === undefined) {
    throw new Error('Aucun témoin de demande')
  }

  return cookie.split(';')[0] ?? ''
}

/** L'identifiant de la demande porté par la redirection vers l'écran de consentement. */
export const requestIdOf = (response: Response): string =>
  new URL(response.headers['location'] as string).searchParams.get('demande') ?? ''

/** Ouvre une demande valable dans un navigateur ; rend l'identifiant, le témoin et le vérificateur. */
export const openRequest = async (
  context: AccountsContext,
  baseUrl: string,
  clientId: string,
  params: AuthorizeParams = {},
): Promise<{ id: string; binder: string; verifier: string }> => {
  const { verifier, challenge } = pkce()
  const response = await authorize(context, baseUrl, {
    client_id: clientId,
    code_challenge: challenge,
    ...params,
  })
  if (response.status !== 302) {
    throw new Error(`Demande refusée : ${response.status}`)
  }

  return { id: requestIdOf(response), binder: binderOf(response), verifier }
}

/** La décision de la personne, depuis le navigateur du témoin. */
export const decide = (
  context: AccountsContext,
  who: Person,
  binder: string,
  id: string,
  body: Record<string, unknown>,
): request.Test =>
  call(context, 'post', `/api/assistants/requests/${id}/decision`, `${who.cookie}; ${binder}`).send(
    body,
  )

/** Le code porté par l'adresse de retour. */
export const codeOf = (redirect: string): string => new URL(redirect).searchParams.get('code') ?? ''

/** Requête au point d'entrée des jetons, en formulaire. */
export const tokenRequest = (
  context: AccountsContext,
  form: Record<string, string>,
): request.Test => request(context.server()).post('/api/oauth/token').type('form').send(form)

export type Tokens = { access: string; refresh: string; clientId: string }

/** Toute la danse pour une personne : inscription, demande, approbation, échange du code. */
export const connectPerson = async (
  context: AccountsContext,
  baseUrl: string,
  who: Person,
  choice: Record<string, unknown> = { approve: true, access: 'write' },
  existingClientId?: string,
): Promise<Tokens> => {
  const clientId = existingClientId ?? (await register(context))
  const opened = await openRequest(context, baseUrl, clientId)
  const decided = await decide(context, who, opened.binder, opened.id, choice)
  if (decided.status !== 200) {
    throw new Error(`Décision refusée : ${decided.status} ${JSON.stringify(decided.body)}`)
  }
  const exchanged = await tokenRequest(context, {
    grant_type: 'authorization_code',
    code: codeOf(decided.body.redirect as string),
    code_verifier: opened.verifier,
    client_id: clientId,
    redirect_uri: LOOPBACK_REDIRECT,
    resource: resourceOf(baseUrl),
  })
  if (exchanged.status !== 200) {
    throw new Error(`Échange refusé : ${exchanged.status} ${JSON.stringify(exchanged.body)}`)
  }

  return {
    access: exchanged.body.access_token as string,
    refresh: exchanged.body.refresh_token as string,
    clientId,
  }
}

/** Efface les compteurs de limite de débit de la base Valkey des tests, sans toucher aux sessions. */
export const clearRateLimits = async (context: AccountsContext): Promise<void> => {
  const client = context.valkey.client
  let cursor = '0'
  do {
    const [next, keys] = await client.scan(cursor, 'MATCH', 'jalon:rl:*', 'COUNT', 500)
    if (keys.length > 0) {
      await client.del(...keys)
    }
    cursor = next
  } while (cursor !== '0')
}

/** Purge les clients, connexions et jetons des tests (les connexions partent avec leurs personnes). */
export const purgeOAuth = async (context: AccountsContext): Promise<void> => {
  await context.prisma.oAuthConnection.deleteMany({})
  await context.prisma.oAuthClient.deleteMany({})
}

export type SeededConnection = { id: string; access: string; refresh: string }

/**
 * Une connexion écrite directement par le dépôt, sans la danse du navigateur : pour les matrices et les cas limites
 * (échue, révoquée, délivrée pour une autre ressource).
 */
export const seedConnection = async (
  context: AccountsContext,
  userId: string,
  options: {
    access?: ConnectionAccess
    limits?: ConnectionLimits
    resource?: string
    expiresAt?: Date
    accessExpiresAt?: Date
  } = {},
): Promise<SeededConnection> => {
  const client = await context.prisma.oAuthClient.create({
    data: {
      clientId: `test-${randomBytes(8).toString('hex')}`,
      name: 'Client écrit par le test',
      redirectUris: [LOOPBACK_REDIRECT],
      refreshAllowed: true,
    },
  })
  const access = ACCESS_TOKEN.generate()
  const refresh = REFRESH_TOKEN.generate()
  const origin = context.app.get<Env>(APP_CONFIG).APP_ORIGIN
  const id = await context.app.get(ConnectionRepo).open(
    {
      userId,
      clientDbId: client.id,
      access: options.access ?? 'write',
      limits: options.limits ?? null,
      resource: options.resource ?? `${origin}/api/mcp`,
      expiresAt: options.expiresAt ?? new Date(Date.now() + 86_400_000),
    },
    {
      accessHash: hashToken(access),
      accessExpiresAt: options.accessExpiresAt ?? new Date(Date.now() + 3_600_000),
      refreshHash: hashToken(refresh),
    },
  )

  return { id, access, refresh }
}
