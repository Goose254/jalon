import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { cookiePair } from '../support/accounts.js'
import { FAKE_CLIENT_SECRET } from '../support/fake-oidc-provider.js'
import type { Fault } from '../support/fake-oidc-provider.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  redirectPath,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'
import { flushTestValkey } from '../support/valkey-test.js'

const REFUSED = '/connexion?sso=refuse'
const UNAVAILABLE = '/connexion?sso=indisponible'
const UNVERIFIED = '/connexion?sso=adresse'

describe('connexion par le fournisseur : refus', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  beforeEach(() => {
    context.provider.fault = null
    context.provider.identity = {
      sub: '9001',
      email: 'refus@example.test',
      name: 'Refus Test',
      preferred_username: 'refus',
    }
  })

  afterEach(() => cleanOidcData(context))

  const lastReason = async (): Promise<unknown> => {
    const events = await context.prisma.auditEvent.findMany({
      where: { action: 'auth.oidc.failure' },
      orderBy: { createdAt: 'desc' },
      take: 1,
    })

    return events[0]?.data
  }

  /** Un compte actif connu du fournisseur : sans défaut, la connexion réussirait. */
  const seedKnownUser = async (): Promise<void> => {
    const user = await context.prisma.user.create({
      data: { email: 'refus@example.test', displayName: 'Refus', status: 'active' },
    })
    await context.prisma.externalIdentity.create({
      data: { userId: user.id, provider: 'gitlab', subject: '9001', username: 'refus' },
    })
  }

  /** Défaut, motif d'audit, code d'erreur OAuth du fournisseur dans l'audit (s'il y en a un), page de retour. */
  const faults: [Fault, string, string | null, string][] = [
    ['issuer', 'id_token_invalid', null, UNAVAILABLE],
    ['audience', 'id_token_invalid', null, UNAVAILABLE],
    ['nonce', 'id_token_invalid', null, UNAVAILABLE],
    ['expired', 'id_token_invalid', null, UNAVAILABLE],
    ['signature', 'id_token_invalid', null, UNAVAILABLE],
    ['unsigned', 'token_error', null, UNAVAILABLE],
    ['email_unverified', 'email_unverified', null, UNVERIFIED],
    ['email_missing', 'email_missing', null, UNVERIFIED],
    ['token_endpoint_error', 'token_error', 'invalid_grant', UNAVAILABLE],
  ]

  it.each(faults)(
    'refuse sans session quand le fournisseur est en défaut : %s',
    async (fault, reason, providerError, page) => {
      await seedKnownUser()
      context.provider.fault = fault

      const journey = await signInWithProvider(context)

      expect(journey.callback.status).toBe(302)
      expect(redirectPath(journey.callback)).toBe(page)
      expect(journey.session).toBeNull()
      expect(await lastReason()).toEqual(
        providerError === null ? { reason } : { reason, providerError },
      )
      expect(await context.prisma.accessRequest.count({ where: { subject: '9001' } })).toBe(0)
    },
  )

  it('une adresse non vérifiée ne rattache rien, même avec une invitation en attente pour elle', async () => {
    await context.invitations.create({ email: 'refus@example.test' })
    context.provider.fault = 'email_unverified'

    const journey = await signInWithProvider(context)

    expect(journey.session).toBeNull()
    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'refus@example.test' },
      include: { externalIdentities: true },
    })
    expect([user.status, user.externalIdentities]).toEqual(['invited', []])
  })

  it('un retour rejoué échoue : la transaction est détruite avant tout échange', async () => {
    await seedKnownUser()
    const start = await request(context.server()).get('/api/auth/oidc/start')
    const returned = context.provider.authorize(String(start.headers['location']))
    const cookie = cookiePair(start, 'jalon_pending')!
    const callback = (): request.Test =>
      request(context.server()).get(`/api/auth/oidc/callback?${returned}`).set('Cookie', cookie)

    const first = await callback()
    const exchanges = context.provider.tokenRequests.length
    const replay = await callback()

    expect(redirectPath(first)).toBe('/')
    expect(redirectPath(replay)).toBe(REFUSED)
    expect(cookiePair(replay, 'jalon_sid')).toBeNull()
    expect(context.provider.tokenRequests).toHaveLength(exchanges)
    expect(await lastReason()).toEqual({ reason: 'transaction_expired' })
  })

  it('un état différent est refusé sans échange de code, et la transaction est tout de même détruite', async () => {
    await seedKnownUser()
    const start = await request(context.server()).get('/api/auth/oidc/start')
    const returned = context.provider.authorize(String(start.headers['location']))
    const cookie = cookiePair(start, 'jalon_pending')!
    const exchanges = context.provider.tokenRequests.length

    const forged = await request(context.server())
      .get(`/api/auth/oidc/callback?${returned.replace(/state=[^&]*/, 'state=forge')}`)
      .set('Cookie', cookie)
    const genuine = await request(context.server())
      .get(`/api/auth/oidc/callback?${returned}`)
      .set('Cookie', cookie)

    expect(redirectPath(forged)).toBe(REFUSED)
    expect(redirectPath(genuine)).toBe(REFUSED)
    expect(context.provider.tokenRequests).toHaveLength(exchanges)
    expect(await context.valkey.client.keys('jalon:oidc:*')).toEqual([])
  })

  it('refuse un retour sans cookie de transaction ou avec un cookie inconnu, sans appeler le fournisseur', async () => {
    const exchanges = context.provider.tokenRequests.length

    const bare = await request(context.server()).get('/api/auth/oidc/callback?code=x&state=y')
    const unknown = await request(context.server())
      .get('/api/auth/oidc/callback?code=x&state=y')
      .set('Cookie', `jalon_pending=${'a'.repeat(43)}`)

    expect([redirectPath(bare), redirectPath(unknown)]).toEqual([REFUSED, REFUSED])
    expect(context.provider.tokenRequests).toHaveLength(exchanges)
  })

  it('refuse une erreur annoncée par le fournisseur', async () => {
    const start = await request(context.server()).get('/api/auth/oidc/start')
    const state = new URL(String(start.headers['location'])).searchParams.get('state')

    const response = await request(context.server())
      .get(`/api/auth/oidc/callback?error=access_denied&state=${state}`)
      .set('Cookie', cookiePair(start, 'jalon_pending')!)

    expect(redirectPath(response)).toBe(REFUSED)
    expect(await lastReason()).toEqual({ reason: 'provider_error', providerError: 'access_denied' })
  })

  it('ne redirige que vers des chemins fixes de APP_ORIGIN, quoi que porte la requête', async () => {
    const response = await request(context.server()).get(
      '/api/auth/oidc/callback?returnTo=https://evil.example&redirect=//evil.example&next=/x',
    )

    expect(response.headers['location']).toBe(`http://localhost:5180${REFUSED}`)
  })

  it("le retour est une navigation GET : ni en-tête CSRF ni origine concordante n'est exigé", async () => {
    await seedKnownUser()
    const start = await request(context.server()).get('/api/auth/oidc/start')
    const returned = context.provider.authorize(String(start.headers['location']))

    const response = await request(context.server())
      .get(`/api/auth/oidc/callback?${returned}`)
      .set('Cookie', cookiePair(start, 'jalon_pending')!)
      .set('Origin', 'https://gitlab.example.test')

    expect(redirectPath(response)).toBe('/')
    expect(cookiePair(response, 'jalon_sid')).not.toBeNull()
  })

  it("l'échange présente le vérificateur PKCE et l'authentification du client, jamais l'état", async () => {
    await seedKnownUser()

    await signInWithProvider(context)

    const exchange = context.provider.tokenRequests.at(-1)!
    expect(exchange.form.get('client_secret')).toBe(FAKE_CLIENT_SECRET)
    expect(exchange.form.get('code_verifier')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(exchange.form.get('grant_type')).toBe('authorization_code')
    expect(exchange.form.has('state')).toBe(false)
  })

  it('limite le départ par adresse (429 neutre) et traite le retour limité comme un refus', async () => {
    for (let call = 0; call < 20; call += 1) {
      await request(context.server()).get('/api/auth/oidc/start')
    }

    const start = await request(context.server()).get('/api/auth/oidc/start')
    const callback = await request(context.server()).get('/api/auth/oidc/callback')

    expect(start.status).toBe(429)
    expect(start.body).toEqual({ statusCode: 429, message: 'Trop de tentatives.' })
    expect(redirectPath(callback)).toBe(REFUSED)
  })
})

describe('connexion par le fournisseur : panne', () => {
  it("un fournisseur injoignable donne la redirection neutre, pas une erreur détaillée, et rien n'est gardé", async () => {
    const context = await createOidcApp()
    try {
      context.provider.fault = 'discovery_down'

      const start = await request(context.server()).get('/api/auth/oidc/start')

      expect(start.status).toBe(302)
      expect(redirectPath(start)).toBe(UNAVAILABLE)
      expect(cookiePair(start, 'jalon_pending')).toBeNull()
      expect(await context.valkey.client.keys('jalon:oidc:*')).toEqual([])

      context.provider.fault = null
      const recovered = await request(context.server()).get('/api/auth/oidc/start')

      expect(String(recovered.headers['location'])).toContain('/oauth/authorize')
    } finally {
      await flushTestValkey(context.valkey.client)
      await closeOidcApp(context)
    }
  })
})
