import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  seedActiveAccount,
  totpCode,
} from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { directAdminGrants } from '../support/authz.js'
import {
  startAndConfirm as startAndConfirmFor,
  withPassword as withPasswordFor,
} from '../support/enrollment.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('invitation et enrôlement', () => {
  let context: AccountsContext
  const server = (): ReturnType<AccountsContext['server']> => context.server()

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

  const withPassword = (grantsAdmin = false): ReturnType<typeof withPasswordFor> =>
    withPasswordFor(context, grantsAdmin)
  const startAndConfirm = (cookie: string): ReturnType<typeof startAndConfirmFor> =>
    startAndConfirmFor(context, cookie)

  describe("contrôle de l'étape", () => {
    const routes = ['totp/start', 'totp/confirm', 'complete']

    it("refuse chaque étape d'enrôlement sans état en attente, avec un cookie bidon ou expiré", async () => {
      const { cookie } = await withPassword()
      await flushTestValkey(context.valkey.client)

      for (const route of routes) {
        const none = await csrfPost(server(), `/api/auth/enrollment/${route}`).send({
          code: '123456',
          acknowledged: true,
        })
        const bogus = await csrfPost(
          server(),
          `/api/auth/enrollment/${route}`,
          `jalon_pending=${'z'.repeat(43)}`,
        ).send({
          code: '123456',
          acknowledged: true,
        })
        const expired = await csrfPost(server(), `/api/auth/enrollment/${route}`, cookie).send({
          code: '123456',
          acknowledged: true,
        })

        expect([none.status, bogus.status, expired.status], route).toEqual([401, 401, 401])
      }
    })

    it("refuse un état de connexion à l'enrôlement et un état d'enrôlement à la connexion", async () => {
      const account = await seedActiveAccount(context, 'stage@example.test')
      const login = await csrfPost(server(), '/api/auth/login').send({
        email: account.email,
        password: PASSWORD,
      })
      const loginCookie = cookiePair(login, 'jalon_pending')!
      const { cookie: enrollmentCookie } = await withPassword()

      for (const route of routes) {
        const response = await csrfPost(
          server(),
          `/api/auth/enrollment/${route}`,
          loginCookie,
        ).send({
          code: totpCode(account.secret),
          acknowledged: true,
        })
        expect(response.status, route).toBe(401)
      }
      const wrongWay = await csrfPost(server(), '/api/auth/login/totp', enrollmentCookie).send({
        code: '123456',
      })
      expect(wrongWay.status).toBe(401)
      expect(cookiePair(wrongWay, 'jalon_sid')).toBeNull()
    })

    it("refuse la fin de l'enrôlement avant la confirmation, sans ouvrir de session", async () => {
      const { cookie } = await withPassword()

      const early = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })
      await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)
      const afterStart = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect([early.status, afterStart.status]).toEqual([409, 409])
      expect(cookiePair(afterStart, 'jalon_sid')).toBeNull()
      expect(await context.valkey.client.keys('jalon:session:*')).toEqual([])
      expect(
        (
          await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
            acknowledged: false,
          })
        ).status,
      ).toBe(400)
    })

    it('ne délivre les codes de secours que sur un code valable, et une seule fois', async () => {
      const { cookie, userId } = await withPassword()
      const noStart = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: '123456',
      })
      const start = await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)
      const wrong = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: totpCode(start.body.secret) === '000000' ? '111111' : '000000',
      })

      expect([noStart.status, wrong.status]).toEqual([400, 400])
      expect(JSON.stringify([noStart.body, wrong.body])).not.toContain('recoveryCodes')
      expect(await context.prisma.recoveryCode.count({ where: { userId } })).toBe(0)

      const good = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: totpCode(start.body.secret),
      })
      const second = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: totpCode(start.body.secret, 1),
      })

      expect(good.body.recoveryCodes).toHaveLength(10)
      expect(second.status).toBe(409)
      expect(second.text).not.toContain('recoveryCodes')
    })

    it('un nouveau départ remplace le secret et efface la progression', async () => {
      const { cookie } = await withPassword()
      const first = await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)
      await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: totpCode(first.body.secret),
      })
      const second = await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)

      expect(second.body.secret).not.toBe(first.body.secret)
      expect(
        (
          await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
            acknowledged: true,
          })
        ).status,
      ).toBe(409)
      const stale = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
        code: totpCode(first.body.secret, 0),
      })
      expect(stale.status).toBe(400)
    })

    it("limite à 5 les essais de confirmation, puis détruit l'état", async () => {
      const { cookie } = await withPassword()
      const start = await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)
      const right = totpCode(start.body.secret)
      const wrong = right === '000000' ? '111111' : '000000'

      const statuses: number[] = []
      for (let attempt = 0; attempt < 6; attempt += 1) {
        statuses.push(
          (
            await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send({
              code: wrong,
            })
          ).status,
        )
      }
      const afterwards = await csrfPost(server(), '/api/auth/enrollment/totp/confirm', cookie).send(
        { code: right },
      )

      expect(statuses).toEqual([400, 400, 400, 400, 400, 429])
      expect(afterwards.status).toBe(401)
    })

    it("revalide l'invitation à chaque étape : une révocation en cours de route tue l'enrôlement", async () => {
      const { cookie, id } = await withPassword()
      await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)
      await context.invitations.revoke(id, null)

      const response = await csrfPost(server(), '/api/auth/enrollment/totp/start', cookie)

      expect(response.status).toBe(401)
      expect(await context.valkey.client.keys('jalon:pending:*')).toEqual([])
    })
  })

  describe('activation', () => {
    it("active le compte, consomme l'invitation, ouvre une session et détruit l'état", async () => {
      const { cookie, userId, id } = await withPassword()
      await startAndConfirm(cookie)

      const complete = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect(complete.status).toBe(200)
      expect(complete.body.isInstanceAdmin).toBe(false)
      const user = await context.prisma.user.findUniqueOrThrow({ where: { id: userId } })
      expect(user.status).toBe('active')
      expect(await directAdminGrants(context.prisma, userId)).toBe(0)
      expect(user.lastSignInAt).not.toBeNull()
      expect(
        (await context.prisma.invitation.findUniqueOrThrow({ where: { id } })).acceptedAt,
      ).not.toBeNull()
      expect(await context.valkey.client.keys('jalon:pending:*')).toEqual([])
      expect(await context.valkey.client.keys('jalon:session:*')).toHaveLength(1)
      const replay = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })
      expect(replay.status).toBe(401)
    })

    it("accorde l'administration quand l'invitation la porte", async () => {
      const { cookie, userId } = await withPassword(true)
      await startAndConfirm(cookie)

      const complete = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect(complete.body.isInstanceAdmin).toBe(true)
      expect(await directAdminGrants(context.prisma, userId)).toBe(1)
    })

    it("refuse l'activation quand l'invitation a expiré entre-temps", async () => {
      const { cookie, id } = await withPassword()
      await startAndConfirm(cookie)
      await context.prisma.invitation.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1) },
      })

      const complete = await csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({
        acknowledged: true,
      })

      expect(complete.status).toBe(401)
      expect(cookiePair(complete, 'jalon_sid')).toBeNull()
      expect(await context.valkey.client.keys('jalon:session:*')).toEqual([])
    })
  })
})
