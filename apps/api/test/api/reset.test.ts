import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { InvitationError } from '../../src/identity/invitation.service.js'
import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  seedActiveAccount,
  tokenOfLink,
  totpCode,
} from '../support/accounts.js'
import type { AccountsContext, SeededAccount } from '../support/accounts.js'
import { directAdminGrants } from '../support/authz.js'
import { startAndConfirm } from '../support/enrollment.js'
import { addPasskey, firstFactorFor, signInWithTotp } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'reset@example.test'
const NEW_PASSWORD = 'un tout nouveau mot de passe 91?'
const DAY_MS = 24 * 60 * 60 * 1000

describe("réinitialisation d'un accès", () => {
  let context: AccountsContext
  const server = (): ReturnType<AccountsContext['server']> => context.server()

  beforeAll(async () => {
    context = await createAccountsApp()
    // Le premier essai compte les sessions de Valkey : les restes d'un autre fichier ne doivent pas y figurer.
    await flushTestValkey(context.valkey.client)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  /** Compte actif avec une clé d'accès, une session ouverte et un lien de réinitialisation posé. */
  const prepared = async (): Promise<{
    account: SeededAccount
    authenticator: SoftwareAuthenticator
    session: string
    token: string
  }> => {
    const account = await seedActiveAccount(context, EMAIL)
    const session = await signInWithTotp(context, account)
    const authenticator = new SoftwareAuthenticator()
    await addPasskey(context, session, authenticator)
    const issued = await context.invitations.createReset({ email: EMAIL })

    return { account, authenticator, session, token: tokenOfLink(issued.link) }
  }

  const setPassword = (token: string, password = NEW_PASSWORD): request.Test =>
    csrfPost(server(), `/api/auth/invitations/${token}/password`).send({ password })

  describe('création du lien', () => {
    it('dure 24 heures, révoque les sessions et laisse mot de passe et seconds facteurs valables', async () => {
      const { account, session, token } = await prepared()
      const now = Date.now()

      const issued = await context.invitations.createReset({ email: EMAIL }, new Date(now))

      expect(issued.expiresAt.getTime() - now).toBe(DAY_MS)
      expect(tokenOfLink(issued.link)).not.toBe(token)
      const me = await request(server()).get('/api/auth/me').set('Cookie', session)
      expect(me.status).toBe(401)
      expect(await context.valkey.client.keys('jalon:session:*')).toEqual([])
      const login = await firstFactorFor(context, EMAIL)
      expect(login.factors).toEqual(['totp', 'passkey', 'recovery'])
      const totp = await csrfPost(server(), '/api/auth/login/totp', login.cookie).send({
        code: totpCode(account.secret, 1),
      })
      expect(totp.status).toBe(204)
    })

    it('révoque le lien précédent, qui ne sert plus', async () => {
      const { token } = await prepared()
      await context.invitations.createReset({ email: EMAIL })

      const read = await request(server()).get(`/api/auth/invitations/${token}`)

      expect(read.status).toBe(404)
    })

    it('est refusé pour un compte inconnu, invité ou désactivé, sans rien créer', async () => {
      const invited = await seedActiveAccount(context, 'invited@example.test')
      await context.prisma.user.update({
        where: { id: invited.userId },
        data: { status: 'invited' },
      })
      const deactivated = await seedActiveAccount(context, 'deactivated@example.test')
      await context.prisma.user.update({
        where: { id: deactivated.userId },
        data: { status: 'deactivated' },
      })

      const reasons: string[] = []
      for (const email of ['nobody@example.test', invited.email, deactivated.email]) {
        await context.invitations.createReset({ email }).catch((error: unknown) => {
          reasons.push((error as InvitationError).reason)
        })
      }

      expect(reasons).toEqual(['user_unknown', 'user_not_active', 'user_not_active'])
      expect(await context.prisma.invitation.count({ where: { purpose: 'reset' } })).toBe(0)
    })

    it("envoie le lien par courriel et ne met aucun jeton dans le journal d'audit", async () => {
      await seedActiveAccount(context, EMAIL)

      const issued = await context.invitations.createReset({ email: EMAIL })

      expect(context.mail.sent.at(-1)?.text).toContain(issued.link)
      const events = JSON.stringify(await context.prisma.auditEvent.findMany())
      expect(events).toContain('invitation.reset_create')
      expect(events).not.toContain(tokenOfLink(issued.link))
    })
  })

  describe('usage du lien', () => {
    it('annonce une réinitialisation puis remplace mot de passe et seconds facteurs en bloc', async () => {
      const { account, token } = await prepared()
      const read = await request(server()).get(`/api/auth/invitations/${token}`)

      const response = await setPassword(token)

      expect(read.body).toEqual({ email: EMAIL, purpose: 'reset' })
      expect(response.status).toBe(200)
      const where = { userId: account.userId }
      expect(await context.prisma.totpCredential.count({ where })).toBe(0)
      expect(await context.prisma.webauthnCredential.count({ where })).toBe(0)
      expect(await context.prisma.recoveryCode.count({ where })).toBe(0)
      const user = await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
      expect(user.status).toBe('active')
    })

    it("ne laisse pas se connecter un compte réinitialisé à moitié, ni avec l'ancien mot de passe ni avec le nouveau", async () => {
      const { token } = await prepared()
      await setPassword(token)

      const withNew = await csrfPost(server(), '/api/auth/login').send({
        email: EMAIL,
        password: NEW_PASSWORD,
      })
      // Le premier refus verrouille le compte un instant : les compteurs repartent de zéro.
      await flushTestValkey(context.valkey.client)
      const withOld = await csrfPost(server(), '/api/auth/login').send({
        email: EMAIL,
        password: PASSWORD,
      })

      expect([withNew.status, withOld.status]).toEqual([401, 401])
    })

    it('mène à une session avec un nouvel authentificateur, et les anciens facteurs ne servent plus', async () => {
      const { account, token } = await prepared()
      const cookie = cookiePair(await setPassword(token), 'jalon_pending')!
      const { secret, codes } = await startAndConfirm(context, cookie)

      const complete = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect(codes).toHaveLength(10)
      expect(complete.status).toBe(200)
      expect(complete.body.email).toBe(EMAIL)
      expect(cookiePair(complete, 'jalon_sid')).not.toBeNull()
      const user = await context.prisma.user.findUniqueOrThrow({ where: { id: account.userId } })
      expect([user.status, await directAdminGrants(context.prisma, account.userId)]).toEqual([
        'active',
        0,
      ])
      const old = await csrfPost(server(), '/api/auth/login').send({
        email: EMAIL,
        password: PASSWORD,
      })
      expect(old.status).toBe(401)
      await flushTestValkey(context.valkey.client)

      const fresh = await firstFactorFor(context, EMAIL, NEW_PASSWORD)
      const freshCode = await csrfPost(server(), '/api/auth/login/totp', fresh.cookie).send({
        code: totpCode(secret, 1),
      })
      const stale = await firstFactorFor(context, EMAIL, NEW_PASSWORD)
      const staleCode = await csrfPost(server(), '/api/auth/login/totp', stale.cookie).send({
        code: totpCode(account.secret, 1),
      })

      expect(fresh.factors).toEqual(['totp', 'recovery'])
      expect([freshCode.status, staleCode.status]).toEqual([204, 401])
    })

    it('ne conserve pas un administrateur : la réinitialisation ne change pas ses droits', async () => {
      const admin = await seedActiveAccount(context, EMAIL, { admin: true })
      const issued = await context.invitations.createReset({ email: EMAIL })
      const password = await setPassword(tokenOfLink(issued.link))
      const cookie = cookiePair(password, 'jalon_pending')!
      await startAndConfirm(context, cookie)

      const complete = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect(complete.body.isInstanceAdmin).toBe(true)
      expect(await directAdminGrants(context.prisma, admin.userId)).toBe(1)
    })

    it('est à usage unique : le lien ne sert plus une fois la réinitialisation terminée', async () => {
      const { token } = await prepared()
      const cookie = cookiePair(await setPassword(token), 'jalon_pending')!
      await startAndConfirm(context, cookie)
      await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({ acknowledged: true })

      const read = await request(server()).get(`/api/auth/invitations/${token}`)
      const again = await setPassword(token)

      expect([read.status, again.status]).toEqual([404, 404])
    })

    it('refuse un lien expiré ou révoqué', async () => {
      const { token } = await prepared()
      await context.prisma.invitation.updateMany({
        where: { purpose: 'reset' },
        data: { expiresAt: new Date(Date.now() - 1000) },
      })

      expect((await setPassword(token)).status).toBe(404)
    })

    it('révoque les sessions ouvertes depuis la pose du lien quand il est utilisé', async () => {
      const { account, token } = await prepared()
      const login = await firstFactorFor(context, EMAIL)
      const late = await csrfPost(server(), '/api/auth/login/totp', login.cookie).send({
        code: totpCode(account.secret, 1),
      })
      const session = cookiePair(late, 'jalon_sid')!
      expect((await request(server()).get('/api/auth/me').set('Cookie', session)).status).toBe(200)

      await setPassword(token)

      expect((await request(server()).get('/api/auth/me').set('Cookie', session)).status).toBe(401)
    })

    it('ne laisse rien à moitié quand la transaction échoue : mot de passe et facteurs restent', async () => {
      const { account, token } = await prepared()
      vi.spyOn(context.prisma.recoveryCode, 'deleteMany').mockImplementation(() => {
        throw new Error('panne simulée')
      })

      const response = await setPassword(token)

      expect(response.status).toBe(500)
      const where = { userId: account.userId }
      expect(await context.prisma.totpCredential.count({ where })).toBe(1)
      expect(await context.prisma.webauthnCredential.count({ where })).toBe(1)
      expect(await context.prisma.recoveryCode.count({ where })).toBe(10)
      vi.restoreAllMocks()
      const login = await csrfPost(server(), '/api/auth/login').send({
        email: EMAIL,
        password: PASSWORD,
      })
      expect(login.status).toBe(200)
    })
  })
})
