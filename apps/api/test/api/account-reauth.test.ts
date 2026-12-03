import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { RecentAuthService } from '../../src/session/recent-auth.service.js'
import { SessionService } from '../../src/session/session.service.js'
import { captureLogs, cookiePair, PASSWORD, totpCode } from '../support/accounts.js'
import { call, rawSessionId, signedIn } from '../support/admin.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  redirectPath,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'
import { addPasskey } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'

const NEW_PASSWORD = 'un tout nouveau mot de passe 91?'
const CONFIRMED = '/compte/securite?sso=confirme'
const REFUSED = '/compte/securite?sso=confirmation-refusee'
const RECENT = { recentAuth: true } as const

describe("authentification récente par le fournisseur d'identité", () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  beforeEach(() => {
    context.provider.fault = null
    context.provider.identity = oidcIdentity('1001', 'personne@example.test')
  })

  afterEach(() => cleanOidcData(context))

  /** Compte rattaché au fournisseur, sans mot de passe, connecté par lui. */
  const providerOnly = async (email = 'sso@example.test', subject = '1001'): Promise<Person> => {
    const user = await context.prisma.user.create({
      data: {
        email,
        displayName: 'Alex Gitlab',
        status: 'active',
        externalIdentities: { create: { provider: 'gitlab', subject, username: 'alex' } },
      },
    })

    return { userId: user.id, ...(await openSession(user.id, 'gitlab')) }
  }

  /** Compte local complet (mot de passe, authentificateur, codes) rattaché au fournisseur. */
  const linkedLocal = async (
    email = 'local@example.test',
  ): Promise<Person & { secret: string }> => {
    const account = await signedIn(context, email)
    await context.prisma.externalIdentity.create({
      data: { userId: account.userId, provider: 'gitlab', subject: '1001', username: 'local' },
    })

    return { ...account, sessionId: rawSessionId(account.session) }
  }

  const openSession = async (
    userId: string,
    method: 'local' | 'gitlab',
  ): Promise<{ session: string; sessionId: string }> => {
    const sessionId = await context.app
      .get(SessionService)
      .create({ userId, ip: null, userAgent: null, method })

    return { session: `jalon_sid=${sessionId}`, sessionId }
  }

  /** Départ depuis la page de sécurité, page d'autorisation simulée, puis retour avec les cookies donnés. */
  const confirmWith = async (
    session: string,
    options: { returnWith?: string[] } = {},
  ): Promise<{ start: Awaited<ReturnType<typeof startReauth>>; path: string }> => {
    const start = await startReauth(session)
    const returned = context.provider.authorize(String(start.body.url))
    const callback = await returnTo(
      returned,
      options.returnWith ?? [cookiePair(start, 'jalon_pending') ?? '', session],
    )

    return { start, path: redirectPath(callback) }
  }

  const startReauth = (session: string) =>
    call(context, 'post', '/api/account/identity/reauth', session)

  const returnTo = (returned: string, cookies: string[]) =>
    call(context, 'get', `/api/auth/oidc/callback?${returned}`).set('Cookie', cookies.join('; '))

  const summary = async (session: string) =>
    (await call(context, 'get', '/api/account/security', session)).body

  /** Événements d'une action pour un acteur : le journal est append-only, les autres tests y laissent les leurs. */
  const auditOf = (action: string, actor: { userId: string }) =>
    context.prisma.auditEvent.findMany({
      where: { action, actorId: actor.userId },
      orderBy: { createdAt: 'asc' },
    })

  type Person = { userId: string; session: string; sessionId: string }

  describe('le départ', () => {
    it('exige une session, et un compte rattaché au fournisseur', async () => {
      const anonymous = await call(context, 'post', '/api/account/identity/reauth')
      const local = await signedIn(context, 'seul@example.test')
      const unlinked = await startReauth(local.session)

      expect(anonymous.status).toBe(401)
      expect(unlinked.status).toBe(409)
      expect(await context.valkey.client.keys('jalon:oidc:*')).toEqual([])
    })

    it('prie le fournisseur de ré-authentifier : prompt=login et max_age', async () => {
      const person = await providerOnly()

      const start = await startReauth(person.session)
      context.provider.authorize(String(start.body.url))

      expect(start.status).toBe(200)
      expect(context.provider.lastAuthorization.get('prompt')).toBe('login')
      expect(context.provider.lastAuthorization.get('max_age')).toBe('120')
      expect(cookiePair(start, 'jalon_pending')).not.toBeNull()
    })
  })

  describe('le retour', () => {
    it("pose le marqueur sur la session sans en ouvrir ni en changer, et le journal n'a ni code ni jeton", async () => {
      const person = await providerOnly()
      let path = ''
      let sessionCookie: string | null = ''
      const logs = await captureLogs(async () => {
        const start = await startReauth(person.session)
        const returned = context.provider.authorize(String(start.body.url))
        const callback = await returnTo(returned, [
          cookiePair(start, 'jalon_pending') ?? '',
          person.session,
        ])
        path = redirectPath(callback)
        sessionCookie = cookiePair(callback, 'jalon_sid')
      })

      const view = await summary(person.session)

      expect(path).toBe(CONFIRMED)
      expect(sessionCookie).toBeNull()
      expect(view.recentAuthUntil).toEqual(expect.any(String))
      expect(new Date(view.recentAuthUntil).getTime()).toBeGreaterThan(Date.now())
      const [event] = await auditOf('account.reauthenticated', person)
      expect(event).toMatchObject({ actorId: person.userId, data: { means: 'provider' } })
      expect(JSON.stringify(event) + logs).not.toMatch(/jeton-d-acces|code=|code_verifier/)
    })

    it('refuse une autre identité du fournisseur', async () => {
      const person = await providerOnly()
      context.provider.identity = oidcIdentity('4242', 'autre@example.test')

      const { path } = await confirmWith(person.session)

      expect(path).toBe(REFUSED)
      expect((await summary(person.session)).recentAuthUntil).toBeNull()
      expect((await auditOf('auth.oidc.failure', person)).at(-1)?.data).toEqual({
        reason: 'reauth_identity',
      })
    })

    it('refuse une adresse non confirmée par le fournisseur', async () => {
      const person = await providerOnly()
      context.provider.fault = 'email_unverified'

      const { path } = await confirmWith(person.session)

      expect(path).toBe('/compte/securite?sso=adresse')
      expect((await summary(person.session)).recentAuthUntil).toBeNull()
    })

    it('refuse une authentification plus ancienne que le départ, ou sans auth_time', async () => {
      const person = await providerOnly()

      context.provider.fault = 'auth_time_stale'
      const stale = await confirmWith(person.session)
      context.provider.fault = 'auth_time_missing'
      const missing = await confirmWith(person.session)

      expect([stale.path, missing.path]).toEqual([REFUSED, REFUSED])
      expect((await summary(person.session)).recentAuthUntil).toBeNull()
      expect((await auditOf('auth.oidc.failure', person)).map((event) => event.data)).toEqual([
        { reason: 'reauth_stale' },
        { reason: 'reauth_stale' },
      ])
    })

    it('refuse une transaction expirée et un retour rejoué', async () => {
      const person = await providerOnly()

      const start = await startReauth(person.session)
      const returned = context.provider.authorize(String(start.body.url))
      const cookies = [cookiePair(start, 'jalon_pending') ?? '', person.session]
      await context.valkey.client.del(await context.valkey.client.keys('jalon:oidc:*'))
      const expired = await returnTo(returned, cookies)

      const fresh = await confirmWith(person.session)
      const consumed = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)
      const replay = await returnTo(returned, cookies)

      expect(redirectPath(expired)).toBe('/connexion?sso=refuse')
      expect(fresh.path).toBe(CONFIRMED)
      expect(consumed.status).toBe(200)
      expect(redirectPath(replay)).toBe('/connexion?sso=refuse')
      expect((await summary(person.session)).recentAuthUntil).toBeNull()
    })

    it("refuse un retour depuis une autre session, d'un autre compte ou sans session", async () => {
      const person = await providerOnly()
      const sibling = await openSession(person.userId, 'gitlab')
      const stranger = await providerOnly('autre@example.test', '2002')
      const results: string[] = []

      // La transaction est détruite par un retour : une nouvelle par essai.
      for (const cookie of [sibling.session, stranger.session, null]) {
        const start = await startReauth(person.session)
        const returned = context.provider.authorize(String(start.body.url))
        const cookies = [
          cookiePair(start, 'jalon_pending') ?? '',
          ...(cookie === null ? [] : [cookie]),
        ]
        results.push(redirectPath(await returnTo(returned, cookies)))
      }

      expect(results).toEqual([REFUSED, REFUSED, REFUSED])
      for (const session of [person, sibling, stranger]) {
        expect((await summary(session.session)).recentAuthUntil).toBeNull()
      }
    })
  })

  describe('le marqueur', () => {
    it("expire au bout de cinq minutes et ne sert qu'une fois", async () => {
      const person = await providerOnly()
      const recent = context.app.get(RecentAuthService)

      await recent.mark(person.sessionId, Date.now() - 6 * 60_000)
      const expired = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)
      await confirmWith(person.session)
      const first = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)
      const second = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)

      expect(expired.status).toBe(428)
      expect(expired.body).toMatchObject({ reason: 'recent_auth_required' })
      expect([first.status, second.status]).toEqual([200, 428])
    })

    it("n'est valable que pour la session qui l'a obtenu", async () => {
      const person = await providerOnly()
      const sibling = await openSession(person.userId, 'gitlab')
      await confirmWith(person.session)

      const response = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        sibling.session,
      ).send(RECENT)

      expect(response.status).toBe(428)
    })

    it('un corps sans mot de passe ni marqueur demandé reste un 400', async () => {
      const person = await providerOnly()

      const response = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send({})

      expect(response.status).toBe(400)
    })
  })

  describe('un compte qui ne se connecte que par le fournisseur', () => {
    it('définit son premier mot de passe après une confirmation, et les autres sessions sont fermées', async () => {
      const person = await providerOnly()
      const sibling = await openSession(person.userId, 'gitlab')
      const body = { ...RECENT, newPassword: NEW_PASSWORD }

      const without = await call(context, 'post', '/api/account/password', person.session).send(
        body,
      )
      await confirmWith(person.session)
      const tooShort = await call(context, 'post', '/api/account/password', person.session).send({
        ...RECENT,
        newPassword: 'court',
      })
      const stillRecent = (await summary(person.session)).recentAuthUntil
      const set = await call(context, 'post', '/api/account/password', person.session).send(body)
      const after = await summary(person.session)
      const revoked = await call(context, 'get', '/api/auth/me', sibling.session)

      expect(without.status).toBe(428)
      expect(tooShort.status).toBe(400)
      expect(stillRecent).not.toBeNull()
      expect(set.status).toBe(204)
      expect(after).toMatchObject({
        passwordSet: true,
        recentAuthUntil: null,
        signInMethods: { password: true, provider: true },
      })
      expect(revoked.status).toBe(401)
      const [event] = await auditOf('account.password.set', person)
      expect(event?.data).toMatchObject({ via: 'provider', revokedSessions: 1 })
      expect(JSON.stringify(event)).not.toContain(NEW_PASSWORD)
    })

    it('met en place un authentificateur en deux temps avec une seule confirmation, puis refuse de retirer le dernier facteur', async () => {
      const person = await providerOnly()
      await confirmWith(person.session)

      const start = await call(context, 'post', '/api/account/totp/start', person.session).send(
        RECENT,
      )
      const wrong = await call(context, 'post', '/api/account/totp/confirm', person.session).send({
        ...RECENT,
        code: '000000',
      })
      const confirm = await call(context, 'post', '/api/account/totp/confirm', person.session).send(
        {
          ...RECENT,
          code: totpCode(start.body.secret, 1),
        },
      )
      const replayed = await call(context, 'post', '/api/account/totp/start', person.session).send(
        RECENT,
      )
      await confirmWith(person.session)
      const remove = await call(context, 'delete', '/api/account/totp', person.session).send(RECENT)

      expect([start.status, wrong.status, confirm.status]).toEqual([200, 400, 204])
      expect(replayed.status).toBe(428)
      expect(remove.status).toBe(409)
      expect((await auditOf('account.totp.replaced', person))[0]?.data).toMatchObject({
        via: 'provider',
      })
    })

    it("ajoute une clé d'accès et régénère les codes de secours", async () => {
      const person = await providerOnly()
      await confirmWith(person.session)

      const options = await call(
        context,
        'post',
        '/api/account/passkeys/options',
        person.session,
      ).send(RECENT)
      const verify = await call(
        context,
        'post',
        '/api/account/passkeys/verify',
        person.session,
      ).send({
        response: new SoftwareAuthenticator().register(options.body),
      })
      const closed = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)
      await confirmWith(person.session)
      const codes = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        person.session,
      ).send(RECENT)

      expect([options.status, verify.status]).toEqual([200, 201])
      expect(closed.status).toBe(428)
      expect(codes.body.recoveryCodes).toHaveLength(10)
      expect((await auditOf('account.passkey.added', person))[0]?.data).toEqual({ via: 'provider' })
      expect((await auditOf('account.recovery.regenerated', person))[0]?.data).toEqual({
        via: 'provider',
      })
    })

    it('ne peut pas se détacher du fournisseur : ce serait perdre son seul accès', async () => {
      const person = await providerOnly()
      await confirmWith(person.session)

      const response = await call(context, 'delete', '/api/account/identity', person.session).send(
        RECENT,
      )

      expect(response.status).toBe(409)
      expect(
        await context.prisma.externalIdentity.count({ where: { userId: person.userId } }),
      ).toBe(1)
    })
  })

  describe('un compte à mot de passe rattaché au fournisseur', () => {
    it('change son mot de passe par le fournisseur, comme par le mot de passe actuel, et le dit au journal', async () => {
      const account = await linkedLocal()
      await confirmWith(account.session)

      const viaProvider = await call(
        context,
        'post',
        '/api/account/password',
        account.session,
      ).send({ ...RECENT, newPassword: NEW_PASSWORD })
      const viaPassword = await call(
        context,
        'post',
        '/api/account/password',
        account.session,
      ).send({
        currentPassword: NEW_PASSWORD,
        newPassword: PASSWORD,
      })

      expect([viaProvider.status, viaPassword.status]).toEqual([204, 204])
      expect(
        (await auditOf('account.password.changed', account)).map(
          (event) => (event.data as { via: string }).via,
        ),
      ).toEqual(['provider', 'password'])
    })

    it("retire une clé d'accès et l'authentificateur, et se détache du fournisseur, chacun par une confirmation", async () => {
      const account = await linkedLocal()
      const added = await addPasskey(context, account.session, new SoftwareAuthenticator())
      const passkeyId = added.body.id as string

      const confirmed = async (method: 'delete', path: string) => {
        await confirmWith(account.session)

        return call(context, method, path, account.session).send(RECENT)
      }
      const totp = await confirmed('delete', '/api/account/totp')
      const passkey = await confirmed('delete', `/api/account/passkeys/${passkeyId}`)
      const unlink = await confirmed('delete', '/api/account/identity')

      expect(totp.status).toBe(204)
      expect(passkey.status).toBe(409)
      expect(unlink.status).toBe(204)
      expect(
        await context.prisma.externalIdentity.count({ where: { userId: account.userId } }),
      ).toBe(0)
      expect((await auditOf('account.totp.removed', account))[0]?.data).toMatchObject({
        via: 'provider',
      })
      expect((await auditOf('account.identity_unlinked', account))[0]?.data).toMatchObject({
        via: 'provider',
      })
    })

    it('un mot de passe actuel faux ne consomme pas le marqueur', async () => {
      const account = await linkedLocal()
      await confirmWith(account.session)

      const wrong = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        account.session,
      ).send({ currentPassword: 'pas le bon mot de passe' })
      const still = (await summary(account.session)).recentAuthUntil
      const right = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        account.session,
      ).send(RECENT)

      expect(wrong.status).toBe(403)
      expect(still).not.toBeNull()
      expect(right.status).toBe(200)
      expect((await auditOf('account.recovery.regenerated', account))[0]?.data).toEqual({
        via: 'provider',
      })
    })

    it('dit comment le compte peut se connecter', async () => {
      const both = await linkedLocal()
      const only = await providerOnly('sso@example.test', '3003')
      const plain = await signedIn(context, 'plain@example.test')

      expect((await summary(both.session)).signInMethods).toEqual({
        password: true,
        provider: true,
      })
      expect((await summary(only.session)).signInMethods).toEqual({
        password: false,
        provider: true,
      })
      expect((await summary(plain.session)).signInMethods).toEqual({
        password: true,
        provider: false,
      })
    })
  })
})
