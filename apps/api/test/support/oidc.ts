import request from 'supertest'

import { cookiePair, createAccountsApp, PASSWORD } from './accounts.js'
import type { AccountsContext } from './accounts.js'
import { call } from './admin.js'
import { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, FakeOidcProvider } from './fake-oidc-provider.js'
import type { FakeIdentity } from './fake-oidc-provider.js'
import { flushTestValkey } from './valkey-test.js'

export type OidcContext = AccountsContext & { provider: FakeOidcProvider }

const KEYS = ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'] as const

/** Application complète configurée pour le faux fournisseur, qui tourne le temps du fichier de test. */
export const createOidcApp = async (): Promise<OidcContext> => {
  const provider = await FakeOidcProvider.start()
  process.env['OIDC_ISSUER'] = provider.issuer
  process.env['OIDC_CLIENT_ID'] = FAKE_CLIENT_ID
  process.env['OIDC_CLIENT_SECRET'] = FAKE_CLIENT_SECRET
  try {
    return { ...(await createAccountsApp()), provider }
  } finally {
    for (const key of KEYS) {
      delete process.env[key]
    }
  }
}

export const closeOidcApp = async (context: OidcContext): Promise<void> => {
  await context.app.close()
  await context.provider.stop()
}

export type Journey = {
  start: request.Response
  callback: request.Response
  /** `nom=valeur` du cookie de session posé par le retour, ou `null`. */
  session: string | null
}

/** Chemin de la redirection, sans l'origine de l'application. */
export const redirectPath = (response: request.Response): string =>
  String(response.headers['location']).replace('http://localhost:5180', '')

/** Parcours complet : départ, page d'autorisation simulée, retour. `identity` remplace celle du faux fournisseur. */
export const signInWithProvider = async (
  context: OidcContext,
  options: { identity?: FakeIdentity; invitation?: string } = {},
): Promise<Journey> => {
  if (options.identity !== undefined) {
    context.provider.identity = options.identity
  }
  const query = options.invitation === undefined ? '' : `?invitation=${options.invitation}`
  const start = await request(context.server()).get(`/api/auth/oidc/start${query}`)
  const returned = context.provider.authorize(String(start.headers['location']))
  const cookie = cookiePair(start, 'jalon_pending')
  const callback = await request(context.server())
    .get(`/api/auth/oidc/callback?${returned}`)
    .set('Cookie', cookie ?? '')

  return { start, callback, session: cookiePair(callback, 'jalon_sid') }
}

export type LinkJourney = {
  /** Réponse du départ (POST authentifié) : son corps porte l'adresse du fournisseur. */
  start: request.Response
  /** `nom=valeur` du cookie de transaction posé par le départ. */
  pending: string
  /** Chaîne de requête du retour, rendue par la page d'autorisation simulée. */
  returned: string
}

/** Départ d'un rattachement par un compte connecté, puis page d'autorisation simulée ; le retour reste à jouer. */
export const startLinking = async (
  context: OidcContext,
  session: string,
  identity?: FakeIdentity,
): Promise<LinkJourney> => {
  if (identity !== undefined) {
    context.provider.identity = identity
  }
  const start = await call(context, 'post', '/api/account/identity/link', session).send({
    currentPassword: PASSWORD,
  })
  const returned = context.provider.authorize(String(start.body.url))

  return { start, pending: cookiePair(start, 'jalon_pending') ?? '', returned }
}

/** Retour du fournisseur avec les cookies donnés. */
export const returnFromProvider = (
  context: OidcContext,
  journey: LinkJourney,
  cookies: string[],
): request.Test =>
  request(context.server())
    .get(`/api/auth/oidc/callback?${journey.returned}`)
    .set('Cookie', cookies.join('; '))

export const oidcIdentity = (sub: string, email: string): FakeIdentity => ({
  sub,
  email,
  name: 'Personne Test',
  preferred_username: `user${sub}`,
})

/** Dernier événement d'audit de la connexion par le fournisseur. */
export const lastOidcAudit = async (
  context: OidcContext,
): Promise<{ action: string; data: unknown; actorId: string | null }> => {
  const events = await context.prisma.auditEvent.findMany({
    where: { action: { startsWith: 'auth.oidc' } },
    orderBy: { createdAt: 'desc' },
    take: 1,
  })

  return events[0]!
}

/** Méthode de connexion de la session, telle que `/auth/me` la rend. */
export const signInMethodOf = async (context: OidcContext, session: string): Promise<string> =>
  (await request(context.server()).get('/api/auth/me').set('Cookie', session)).body.signInMethod

/** Efface les comptes et demandes de test, puis vide Valkey. */
export const cleanOidcData = async (context: OidcContext): Promise<void> => {
  await context.prisma.accessRequest.deleteMany({
    where: { email: { endsWith: '@example.test', mode: 'insensitive' } },
  })
  await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
  await flushTestValkey(context.valkey.client)
}
