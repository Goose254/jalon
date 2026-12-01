import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { captureLogs, createAccountsApp } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import type { SignedIn } from '../support/admin.js'
import {
  FAKE_CLIENT_ID,
  FAKE_CLIENT_SECRET,
  FakeOidcProvider,
} from '../support/fake-oidc-provider.js'
import { oidcIdentity, redirectPath, signInWithProvider } from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'
import { flushTestValkey } from '../support/valkey-test.js'

/** Le fournisseur réglé dans l'interface (source « base »), pas par l'environnement : l'échange passe par l'appel sortant gardé. */
describe("connexion par un fournisseur réglé dans les réglages de l'instance", () => {
  let context: OidcContext
  let admin: SignedIn

  const configure = async (clientSecret: string): Promise<void> => {
    const saved = await call(context, 'put', '/api/admin/settings/sso', admin.session).send({
      issuer: context.provider.issuer,
      clientId: FAKE_CLIENT_ID,
      clientSecret,
      buttonLabel: 'Notre GitLab',
      accessRequests: true,
    })
    expect(saved.status).toBe(204)
  }

  beforeAll(async () => {
    const base = await createAccountsApp()
    context = { ...base, provider: await FakeOidcProvider.start() }
    admin = await signedIn(context, 'reglages-sso@example.test', true)
  })

  afterAll(async () => {
    await context.prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'oidc.' } } })
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
    await context.app.close()
    await context.provider.stop()
  })

  afterEach(async () => {
    context.provider.fault = null
    await context.prisma.accessRequest.deleteMany({
      where: { email: { endsWith: '@example.test' } },
    })
  })

  it("l'échange présente l'authentification du client en en-tête et un corps de formulaire, et la connexion aboutit", async () => {
    await configure(FAKE_CLIENT_SECRET)
    const known = await context.prisma.user.create({
      data: { email: 'base@example.test', displayName: 'Base', status: 'active' },
    })
    await context.prisma.externalIdentity.create({
      data: { userId: known.id, provider: 'gitlab', subject: '8001', username: 'base' },
    })
    const before = context.provider.tokenRequests.length

    const journey = await signInWithProvider(context, {
      identity: oidcIdentity('8001', 'base@example.test'),
    })

    expect(redirectPath(journey.callback)).toBe('/')
    expect(journey.session).not.toBeNull()
    const exchange = context.provider.tokenRequests.at(-1)!
    expect(context.provider.tokenRequests).toHaveLength(before + 1)
    // Le secret part dans le corps : ce fournisseur, comme GitLab, compare l'en-tête Basic sans le décoder.
    expect(exchange.authorization).toBeUndefined()
    expect([exchange.form.get('client_id'), exchange.form.get('client_secret')]).toEqual([
      FAKE_CLIENT_ID,
      FAKE_CLIENT_SECRET,
    ])
    expect(exchange.contentType).toMatch(/^application\/x-www-form-urlencoded/)
    expect(exchange.form.get('grant_type')).toBe('authorization_code')
  })

  it("un fournisseur qui n'annonce que l'en-tête Basic le reçoit, encodé selon la norme", async () => {
    context.provider.basicOnly = true
    try {
      // La découverte est gardée par réglage : un passage par un autre secret la fait relire avec ce fournisseur.
      await configure('un-secret-de-passage')
      await signInWithProvider(context, { identity: oidcIdentity('8002', 'basic@example.test') })
      await configure(FAKE_CLIENT_SECRET)
      const known = await context.prisma.user.create({
        data: { email: 'basic@example.test', displayName: 'Basic', status: 'active' },
      })
      await context.prisma.externalIdentity.create({
        data: { userId: known.id, provider: 'gitlab', subject: '8002', username: 'basic' },
      })

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('8002', 'basic@example.test'),
      })

      expect(journey.session).not.toBeNull()
      const exchange = context.provider.tokenRequests.at(-1)!
      expect(exchange.authorization).toMatch(/^Basic /)
      expect(exchange.form.has('client_secret')).toBe(false)
    } finally {
      context.provider.basicOnly = false
    }
  })

  it("un secret refusé par le fournisseur laisse son code d'erreur OAuth dans l'audit, sans texte libre ni secret", async () => {
    await configure('un-autre-secret')
    let events: { data: unknown }[] = []

    const logs = await captureLogs(async () => {
      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('8002', 'refuse-base@example.test'),
      })
      expect(redirectPath(journey.callback)).toBe('/connexion?sso=indisponible')
      events = await context.prisma.auditEvent.findMany({
        where: { action: 'auth.oidc.failure' },
        orderBy: { createdAt: 'desc' },
        take: 1,
      })
    })

    expect(events[0]?.data).toEqual({ reason: 'token_error', providerError: 'invalid_client' })
    expect(JSON.stringify(events) + logs).not.toMatch(
      /un-autre-secret|Client authentication failed/,
    )
  })

  it('le faux fournisseur refuse un échange sans authentification du client, comme un vrai', async () => {
    const response = await fetch(`${context.provider.issuer}/oauth/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code&code=x',
    })

    expect(response.status).toBe(401)
    expect(((await response.json()) as { error: string }).error).toBe('invalid_client')
  })
})
