import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { cookiePair, setCookieLine } from '../support/accounts.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  lastOidcAudit,
  oidcIdentity,
  redirectPath,
  signInMethodOf,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

describe('connexion par le fournisseur : admission', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  beforeEach(() => {
    context.provider.fault = null
  })

  afterEach(() => cleanOidcData(context))

  describe('départ', () => {
    it('annonce la méthode sur /auth/methods', async () => {
      const response = await request(context.server()).get('/api/auth/methods')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ password: true, gitlab: true, ssoLabel: 'GitLab' })
    })

    it("redirige vers le fournisseur avec état, nonce et défi PKCE, et pose un cookie Lax d'usage unique", async () => {
      const response = await request(context.server()).get('/api/auth/oidc/start')
      const target = new URL(String(response.headers['location']))

      expect(response.status).toBe(302)
      expect(target.origin + target.pathname).toBe(`${context.provider.issuer}/oauth/authorize`)
      expect(Object.fromEntries(target.searchParams)).toMatchObject({
        response_type: 'code',
        client_id: 'jalon-test-client',
        scope: 'openid profile email',
        redirect_uri: 'http://localhost:5180/api/auth/oidc/callback',
        code_challenge_method: 'S256',
      })
      for (const name of ['state', 'nonce', 'code_challenge']) {
        expect(target.searchParams.get(name)).toMatch(/^[A-Za-z0-9_-]{43}$/)
      }
      expect(target.searchParams.get('code_verifier')).toBeNull()
      const cookie = setCookieLine(response, 'jalon_pending')!
      expect(cookie).toMatch(/HttpOnly/)
      expect(cookie).toMatch(/SameSite=Lax/)
      expect(await context.valkey.client.keys('jalon:oidc:*')).toHaveLength(1)
    })
  })

  describe('identité déjà connue', () => {
    it('ouvre une session de méthode gitlab, sans second facteur', async () => {
      const user = await context.prisma.user.create({
        data: { email: 'connu@example.test', displayName: 'Connu', status: 'active' },
      })
      await context.prisma.externalIdentity.create({
        data: { userId: user.id, provider: 'gitlab', subject: '2001', username: 'connu' },
      })

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('2001', 'connu@example.test'),
      })

      expect(journey.callback.status).toBe(302)
      expect(redirectPath(journey.callback)).toBe('/')
      expect(journey.session).not.toBeNull()
      expect(await signInMethodOf(context, journey.session!)).toBe('gitlab')
      expect(cookiePair(journey.callback, 'jalon_pending')).toBeNull()
      expect(await lastOidcAudit(context)).toMatchObject({
        action: 'auth.oidc.success',
        actorId: user.id,
        data: { via: 'identity' },
      })
    })

    it("retrouve le compte par l'identité même si l'adresse du fournisseur a changé", async () => {
      const user = await context.prisma.user.create({
        data: { email: 'ancien@example.test', displayName: 'Ancien', status: 'active' },
      })
      await context.prisma.externalIdentity.create({
        data: { userId: user.id, provider: 'gitlab', subject: '2002', username: 'ancien' },
      })

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('2002', 'nouvelle@example.test'),
      })

      expect(redirectPath(journey.callback)).toBe('/')
      expect(journey.session).not.toBeNull()
    })

    it('refuse un compte désactivé et un compte invité sans invitation', async () => {
      const deactivated = await context.prisma.user.create({
        data: { email: 'desactive@example.test', displayName: 'D', status: 'deactivated' },
      })
      const invited = await context.prisma.user.create({
        data: { email: 'invite-seul@example.test', displayName: 'I', status: 'invited' },
      })
      await context.prisma.externalIdentity.createMany({
        data: [
          { userId: deactivated.id, provider: 'gitlab', subject: '2003', username: 'd' },
          { userId: invited.id, provider: 'gitlab', subject: '2004', username: 'i' },
        ],
      })

      const first = await signInWithProvider(context, {
        identity: oidcIdentity('2003', 'desactive@example.test'),
      })
      const reason = await lastOidcAudit(context)
      const second = await signInWithProvider(context, {
        identity: oidcIdentity('2004', 'invite-seul@example.test'),
      })

      expect([first.session, second.session]).toEqual([null, null])
      expect([redirectPath(first.callback), redirectPath(second.callback)]).toEqual([
        '/connexion?sso=desactive',
        '/connexion?sso=refuse',
      ])
      expect(reason.data).toEqual({ reason: 'account_deactivated' })
      expect((await lastOidcAudit(context)).data).toEqual({ reason: 'account_not_admitted' })
    })
  })

  describe('invitation', () => {
    it("avec le jeton : consomme l'invitation, active le compte, rattache l'identité et ouvre la session (adresse insensible à la casse)", async () => {
      const issued = await context.invitations.create({ email: 'invite@example.test' })
      const token = issued.link.split('/').at(-1)!

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('3001', 'Invite@Example.test'),
        invitation: token,
      })

      expect(redirectPath(journey.callback)).toBe('/')
      expect(await signInMethodOf(context, journey.session!)).toBe('gitlab')
      const user = await context.prisma.user.findUniqueOrThrow({
        where: { email: 'invite@example.test' },
        include: { externalIdentities: true, invitations: true },
      })
      expect(user.status).toBe('active')
      expect(user.externalIdentities).toMatchObject([{ provider: 'gitlab', subject: '3001' }])
      expect(user.invitations[0]?.acceptedAt).not.toBeNull()
      expect((await lastOidcAudit(context)).data).toEqual({ via: 'invitation' })
    })

    it("sans le jeton : une invitation en attente pour l'adresse confirmée suffit", async () => {
      await context.invitations.create({ email: 'attente@example.test' })

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('3002', 'attente@example.test'),
      })

      expect(journey.session).not.toBeNull()
      expect((await lastOidcAudit(context)).data).toEqual({ via: 'invitation_email' })
    })

    it("un jeton qui vise une autre adresse n'admet personne et la demande d'accès est enregistrée", async () => {
      const issued = await context.invitations.create({ email: 'autre@example.test' })

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('3003', 'intrus@example.test'),
        invitation: issued.link.split('/').at(-1)!,
      })

      expect(journey.session).toBeNull()
      expect(redirectPath(journey.callback)).toBe('/connexion?sso=demande')
      const target = await context.prisma.user.findUniqueOrThrow({
        where: { email: 'autre@example.test' },
      })
      expect(target.status).toBe('invited')
    })

    it("une invitation consommée ou révoquée n'admet plus", async () => {
      const issued = await context.invitations.create({ email: 'revoquee@example.test' })
      await context.invitations.revoke(issued.id, null)

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('3004', 'revoquee@example.test'),
        invitation: issued.link.split('/').at(-1)!,
      })

      expect(journey.session).toBeNull()
      expect(redirectPath(journey.callback)).toBe('/connexion?sso=demande')
    })
  })
})
