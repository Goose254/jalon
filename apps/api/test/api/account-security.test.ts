import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { TotpService } from '../../src/credentials/totp.service.js'
import { SessionService } from '../../src/session/session.service.js'
import { createAccountsApp, PASSWORD, seedActiveAccount, totpCode } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import { addPasskey, firstFactorFor, signInWithTotp } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'account@example.test'
/** Instant décalé de `steps` pas de 30 secondes. */
const at = (steps: number): number => Date.now() + steps * 30_000
const NEW_PASSWORD = 'un tout nouveau mot de passe 91?'

describe('sécurité du compte connecté', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  /** Compte connecté par le fournisseur d'identité : aucun mot de passe, session ouverte par GitLab. */
  const ssoSession = async (): Promise<string> => {
    const user = await context.prisma.user.create({
      data: {
        email: 'sso@example.test',
        displayName: 'Alex Gitlab',
        status: 'active',
        externalIdentities: { create: { provider: 'gitlab', subject: 's-1', username: 'alex' } },
      },
    })
    const id = await context.app
      .get(SessionService)
      .create({ userId: user.id, ip: null, userAgent: null, method: 'gitlab' })

    return `jalon_sid=${id}`
  }

  const CHANGES = [
    ['post', '/api/account/password', { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }],
    ['post', '/api/account/totp/start', { currentPassword: PASSWORD }],
    ['post', '/api/account/totp/confirm', { currentPassword: PASSWORD, code: '123456' }],
    ['delete', '/api/account/totp', { currentPassword: PASSWORD }],
    ['post', '/api/account/recovery-codes/regenerate', { currentPassword: PASSWORD }],
  ] as const

  it('refuse sans session (401) toutes les routes du compte', async () => {
    const routes = [
      ['get', '/api/account/security'],
      ['get', '/api/account/sessions'],
      ['post', '/api/account/sessions/revoke-others'],
      ['delete', `/api/account/sessions/${'a'.repeat(64)}`],
      ...CHANGES.map(([method, path]) => [method, path] as const),
    ] as const

    for (const [method, path] of routes) {
      expect((await call(context, method, path)).status, `${method} ${path}`).toBe(401)
    }
  })

  it('résume les facteurs sans rien exposer de secret', async () => {
    const account = await signedIn(context, EMAIL)
    await addPasskey(context, account.session, new SoftwareAuthenticator())

    const response = await call(context, 'get', '/api/account/security', account.session)

    expect(response.body).toEqual({
      signInMethod: 'local',
      passwordSet: true,
      totpEnrolled: true,
      passkeyCount: 1,
      recoveryCodesLeft: 10,
      passwordPolicy: { minLength: 12, maxLength: 200 },
      signInMethods: { password: true, provider: false },
      recentAuthUntil: null,
    })
  })

  it('un compte GitLab sans mot de passe : méthode gitlab, et un mot de passe donné ne mène à rien (409)', async () => {
    const session = await ssoSession()

    const summary = await call(context, 'get', '/api/account/security', session)
    const me = await call(context, 'get', '/api/auth/me', session)
    const responses = []
    for (const [method, path, body] of CHANGES) {
      responses.push(await call(context, method, path, session).send(body))
    }

    expect(summary.body).toMatchObject({ signInMethod: 'gitlab', passwordSet: false })
    expect(me.body.signInMethod).toBe('gitlab')
    expect(responses.map((response) => response.status)).toEqual([409, 409, 409, 409, 409])
  })

  describe('mot de passe', () => {
    it('refuse un mot de passe actuel faux (403), le compte comme un échec, et verrouille aussitôt', async () => {
      const account = await signedIn(context, EMAIL)
      const before = await context.prisma.auditEvent.count({
        where: { action: 'account.password.failure', actorId: account.userId },
      })

      const wrong = await call(context, 'post', '/api/account/password', account.session).send({
        currentPassword: 'pas le bon mot de passe',
        newPassword: NEW_PASSWORD,
      })
      const locked = await call(context, 'post', '/api/account/password', account.session).send({
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      })
      const login = await firstFactorFor(context, EMAIL)

      expect(wrong.status).toBe(403)
      expect(wrong.body).toEqual({ statusCode: 403, message: 'Accès refusé.' })
      expect(locked.status).toBe(429)
      expect(login.cookie).toBeNull()
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'account.password.failure', actorId: account.userId },
        }),
      ).toBe(before + 1)
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'account.password.changed', actorId: account.userId },
        }),
      ).toBe(0)
    })

    it("applique la limite de l'étape du mot de passe : la sixième tentative par compte répond 429", async () => {
      const account = await signedIn(context, EMAIL)

      const statuses: number[] = []
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const response = await call(context, 'post', '/api/account/password', account.session).send(
          {
            currentPassword: PASSWORD,
            newPassword: 'court',
          },
        )
        statuses.push(response.status)
      }

      expect(statuses.slice(0, 4)).toEqual([400, 400, 400, 400])
      expect(statuses.slice(-1)).toEqual([429])
    })

    it('change le mot de passe, révoque les autres sessions et garde la courante', async () => {
      const account = await signedIn(context, EMAIL)
      const other = await signInWithTotp(context, account, 1)

      const response = await call(context, 'post', '/api/account/password', account.session).send({
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      })
      const current = await call(context, 'get', '/api/auth/me', account.session)
      const revoked = await call(context, 'get', '/api/auth/me', other)
      const newLogin = await firstFactorFor(context, EMAIL, NEW_PASSWORD)

      expect(response.status).toBe(204)
      expect(response.text).toBe('')
      expect([current.status, revoked.status]).toEqual([200, 401])
      expect(newLogin.cookie).toBeTruthy()
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'account.password.changed', actorId: account.userId },
        }),
      ).toBe(1)
    })

    it('refuse un nouveau mot de passe qui ne respecte pas la règle (400, motif) sans le changer', async () => {
      const account = await signedIn(context, EMAIL)

      const response = await call(context, 'post', '/api/account/password', account.session).send({
        currentPassword: PASSWORD,
        newPassword: 'trop court',
      })
      const missing = await call(context, 'post', '/api/account/password', account.session).send({
        currentPassword: PASSWORD,
      })

      expect(response.status).toBe(400)
      expect(response.body.reason).toBe('too_short')
      expect(missing.status).toBe(400)
    })
  })

  describe('authentificateur', () => {
    it("remplace l'authentificateur : l'ancien vaut jusqu'à la confirmation, puis plus", async () => {
      const account = await signedIn(context, EMAIL)
      const totp = context.app.get(TotpService)

      const start = await call(context, 'post', '/api/account/totp/start', account.session).send({
        currentPassword: PASSWORD,
      })
      const oldStillValid = await totp.verifyLogin(
        account.userId,
        totpCode(account.secret, 1),
        at(1),
      )
      const confirm = await call(
        context,
        'post',
        '/api/account/totp/confirm',
        account.session,
      ).send({
        currentPassword: PASSWORD,
        code: totpCode(start.body.secret, 1),
      })
      const replayed = await call(
        context,
        'post',
        '/api/account/totp/confirm',
        account.session,
      ).send({
        currentPassword: PASSWORD,
        code: totpCode(start.body.secret, 1),
      })

      expect(start.status).toBe(200)
      expect(Object.keys(start.body).sort()).toEqual(['otpauthUri', 'secret'])
      expect(oldStillValid).toBe(true)
      expect(confirm.status).toBe(204)
      expect(replayed.status).toBe(400)
      expect(await totp.verifyLogin(account.userId, totpCode(account.secret, 2), at(2))).toBe(false)
      expect(await totp.verifyLogin(account.userId, totpCode(start.body.secret, 2), at(2))).toBe(
        true,
      )
    })

    it("un code faux ou une confirmation sans démarrage répond 400 et garde l'ancien authentificateur", async () => {
      const account = await signedIn(context, EMAIL)
      const totp = context.app.get(TotpService)

      const without = await call(
        context,
        'post',
        '/api/account/totp/confirm',
        account.session,
      ).send({
        currentPassword: PASSWORD,
        code: totpCode(account.secret, 1),
      })
      await call(context, 'post', '/api/account/totp/start', account.session).send({
        currentPassword: PASSWORD,
      })
      const wrong = await call(context, 'post', '/api/account/totp/confirm', account.session).send({
        currentPassword: PASSWORD,
        code: '000000',
      })

      expect([without.status, wrong.status]).toEqual([400, 400])
      expect(await totp.verifyLogin(account.userId, totpCode(account.secret, 1), at(1))).toBe(true)
    })

    it('exige le mot de passe actuel pour démarrer (403 sinon)', async () => {
      const account = await signedIn(context, EMAIL)

      const response = await call(context, 'post', '/api/account/totp/start', account.session).send(
        {
          currentPassword: 'pas le bon mot de passe',
        },
      )

      expect(response.status).toBe(403)
      expect(await context.valkey.client.keys('jalon:totp-replacement:*')).toEqual([])
    })

    it("retire l'authentificateur quand une clé d'accès reste, le refuse (409) quand c'est le dernier facteur", async () => {
      const account = await signedIn(context, EMAIL)

      const last = await call(context, 'delete', '/api/account/totp', account.session).send({
        currentPassword: PASSWORD,
      })
      await addPasskey(context, account.session, new SoftwareAuthenticator())
      const removed = await call(context, 'delete', '/api/account/totp', account.session).send({
        currentPassword: PASSWORD,
      })
      const summary = await call(context, 'get', '/api/account/security', account.session)

      expect(last.status).toBe(409)
      expect(removed.status).toBe(204)
      expect(summary.body).toMatchObject({ totpEnrolled: false, passkeyCount: 1 })
    })
  })

  describe('codes de secours', () => {
    it('régénère dix codes une seule fois ; les anciens ne valent plus et rien ne figure au journal', async () => {
      const account = await signedIn(context, EMAIL)

      const response = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        account.session,
      ).send({ currentPassword: PASSWORD })
      const summary = await call(context, 'get', '/api/account/security', account.session)
      const events = await context.prisma.auditEvent.findMany({
        where: { action: 'account.recovery.regenerated', actorId: account.userId },
      })

      expect(response.status).toBe(200)
      expect(response.body.recoveryCodes).toHaveLength(10)
      expect(
        response.body.recoveryCodes.some((code: string) => account.recoveryCodes.includes(code)),
      ).toBe(false)
      expect(summary.body.recoveryCodesLeft).toBe(10)
      expect(JSON.stringify(events)).not.toContain(response.body.recoveryCodes[0])
      expect(events).toHaveLength(1)
    })

    it('exige le mot de passe actuel (403 sinon) et ne change rien', async () => {
      const account = await signedIn(context, EMAIL)

      const response = await call(
        context,
        'post',
        '/api/account/recovery-codes/regenerate',
        account.session,
      ).send({ currentPassword: 'pas le bon mot de passe' })
      const stored = await context.prisma.recoveryCode.count({ where: { userId: account.userId } })

      expect(response.status).toBe(403)
      expect(stored).toBe(10)
    })
  })

  it('un compte sans mot de passe enregistré ne peut pas être confondu avec un compte local', async () => {
    const local = await seedActiveAccount(context, EMAIL)
    await context.prisma.passwordCredential.delete({ where: { userId: local.userId } })
    const session = await context.app
      .get(SessionService)
      .create({ userId: local.userId, ip: null, userAgent: null, method: 'local' })

    const response = await call(
      context,
      'post',
      '/api/account/password',
      `jalon_sid=${session}`,
    ).send({
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    })

    expect(response.status).toBe(409)
  })
})
