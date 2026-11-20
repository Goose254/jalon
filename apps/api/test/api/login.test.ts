import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { PasswordService } from '../../src/credentials/password.service.js'
import { hashToken } from '../../src/crypto/token.js'
import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  seedActiveAccount,
  totpCode,
} from '../support/accounts.js'
import type { AccountsContext, SeededAccount } from '../support/accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'login@example.test'
const GENERIC_401 = { statusCode: 401, message: 'Authentification requise.' }

describe('connexion locale', () => {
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

  const password = (email: string, secret: string = PASSWORD): request.Test =>
    csrfPost(server(), '/api/auth/login').send({ email, password: secret })

  /** Mot de passe accepté : renvoie le cookie de l'étape de connexion. */
  const firstFactor = async (email: string = EMAIL): Promise<string> =>
    cookiePair(await password(email), 'jalon_pending')!

  const sessionKeys = (): Promise<string[]> => context.valkey.client.keys('jalon:session:*')

  describe('premier facteur', () => {
    it("ne donne qu'un état en attente : ni cookie de session, ni session dans Valkey", async () => {
      await seedActiveAccount(context, EMAIL)

      const response = await password(EMAIL.toUpperCase())

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ factors: ['totp', 'recovery'] })
      expect(cookiePair(response, 'jalon_sid')).toBeNull()
      expect(cookiePair(response, 'jalon_pending')).not.toBeNull()
      expect(await sessionKeys()).toEqual([])
      expect(
        (
          await request(server())
            .get('/api/auth/me')
            .set('Cookie', cookiePair(response, 'jalon_pending')!)
        ).status,
      ).toBe(401)
    })

    it('répond la même 401 pour une adresse inconnue, un mauvais mot de passe, un compte invité et un compte désactivé', async () => {
      await seedActiveAccount(context, EMAIL)
      const deactivated = await seedActiveAccount(context, 'deactivated@example.test')
      await context.prisma.user.update({
        where: { id: deactivated.userId },
        data: { status: 'deactivated' },
      })
      const invited = await seedActiveAccount(context, 'invited@example.test')
      await context.prisma.user.update({
        where: { id: invited.userId },
        data: { status: 'invited' },
      })

      const responses = [
        await password('inconnu@example.test'),
        await password(EMAIL, 'un mauvais mot de passe 12'),
        await password('deactivated@example.test'),
        await password('invited@example.test'),
      ]

      for (const response of responses) {
        expect([response.status, response.body]).toEqual([401, GENERIC_401])
        expect(cookiePair(response, 'jalon_pending')).toBeNull()
        expect(response.headers['set-cookie']).toBeUndefined()
      }
    })

    it('paie une vérification argon2 même quand le compte est inconnu, désactivé ou invité', async () => {
      await seedActiveAccount(context, EMAIL)
      const deactivated = await seedActiveAccount(context, 'deactivated@example.test')
      await context.prisma.user.update({
        where: { id: deactivated.userId },
        data: { status: 'deactivated' },
      })
      const passwords = context.app.get(PasswordService)
      const dummy = vi.spyOn(passwords, 'verifyDummy')
      const real = vi.spyOn(passwords, 'verify')

      await password('inconnu@example.test')
      await password('deactivated@example.test')
      expect([dummy.mock.calls.length, real.mock.calls.length]).toEqual([2, 0])
      await password(EMAIL, 'un mauvais mot de passe 12')

      expect([dummy.mock.calls.length, real.mock.calls.length]).toEqual([2, 1])
    })

    it('refuse en 401 un compte sans authentificateur confirmé, comme un mauvais mot de passe', async () => {
      const account = await seedActiveAccount(context, EMAIL)
      await context.prisma.totpCredential.delete({ where: { userId: account.userId } })

      const response = await password(EMAIL)

      expect([response.status, response.body]).toEqual([401, GENERIC_401])
    })

    it('refuse un corps mal formé en 400 sans écho', async () => {
      const response = await csrfPost(server(), '/api/auth/login').send({
        email: 12,
        password: ['x'],
      })

      expect(response.status).toBe(400)
      expect(response.text).not.toContain('12')
    })

    it("journalise les échecs sans mot de passe ni adresse, avec un motif réservé à l'audit", async () => {
      const account = await seedActiveAccount(context, EMAIL)
      await password('inconnu@example.test', 'mot de passe inconnu 77')
      await password(EMAIL, 'un mauvais mot de passe 12')

      const events = await context.prisma.auditEvent.findMany({
        where: {
          action: 'auth.password.failure',
          OR: [{ actorId: account.userId }, { actorId: null }],
        },
        orderBy: { createdAt: 'desc' },
        take: 2,
      })

      expect(events.map((event) => (event.data as { reason: string }).reason).sort()).toEqual([
        'unknown_account',
        'wrong_password',
      ])
      expect(JSON.stringify(events)).not.toMatch(
        /mot de passe inconnu|un mauvais mot de passe|inconnu@example/,
      )
    })
  })

  describe('second facteur', () => {
    let account: SeededAccount

    const withFirstFactor = async (): Promise<string> => {
      account = await seedActiveAccount(context, EMAIL)

      return firstFactor()
    }

    it("ouvre la session, détruit l'état en attente et efface son cookie", async () => {
      const cookie = await withFirstFactor()

      const response = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
        code: totpCode(account.secret),
      })

      expect(response.status).toBe(204)
      const session = cookiePair(response, 'jalon_sid')!
      expect(session).not.toBeNull()
      expect(String(response.headers['set-cookie'])).toMatch(/jalon_pending=;/)
      expect(await context.valkey.client.keys('jalon:pending:*')).toEqual([])
      expect(await sessionKeys()).toHaveLength(1)
      expect((await request(server()).get('/api/auth/me').set('Cookie', session)).body.email).toBe(
        EMAIL,
      )
      const reused = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
        code: totpCode(account.secret, 1),
      })
      expect(reused.status).toBe(401)
      expect(
        (await context.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).lastSignInAt,
      ).not.toBeNull()
    })

    it('refuse sans état en attente, avec un état expiré et avec un état bidon', async () => {
      await withFirstFactor()

      const none = await csrfPost(server(), '/api/auth/login/totp').send({
        code: totpCode(account.secret),
      })
      const bogus = await csrfPost(
        server(),
        '/api/auth/login/recovery',
        `jalon_pending=${'z'.repeat(43)}`,
      ).send({
        code: account.recoveryCodes[0],
      })

      expect([none.status, bogus.status]).toEqual([401, 401])
      expect(await sessionKeys()).toEqual([])
    })

    it('refuse un code faux ou mal formé en 401 générique, sans session', async () => {
      const cookie = await withFirstFactor()
      const right = totpCode(account.secret)
      const wrong = right === '000000' ? '111111' : '000000'

      const results = [wrong, 'abcdef', '', '12345'].map((code) =>
        csrfPost(server(), '/api/auth/login/totp', cookie).send({ code }),
      )
      const settled = await Promise.all(results)

      for (const response of settled) {
        expect([response.status, response.body]).toEqual([401, GENERIC_401])
      }
      expect(await sessionKeys()).toEqual([])
    })

    it("n'accepte pas deux fois le même code d'authentificateur", async () => {
      const first = await withFirstFactor()
      const code = totpCode(account.secret, 1)
      const ok = await csrfPost(server(), '/api/auth/login/totp', first).send({ code })
      const second = await firstFactor()
      const replay = await csrfPost(server(), '/api/auth/login/totp', second).send({ code })

      expect([ok.status, replay.status]).toEqual([204, 401])
    })

    it('accepte un code de secours une seule fois, saisi en minuscules et sans tirets', async () => {
      const cookie = await withFirstFactor()
      const code = account.recoveryCodes[3]!.toLowerCase().replaceAll('-', '')

      const ok = await csrfPost(server(), '/api/auth/login/recovery', cookie).send({ code })
      const again = await csrfPost(server(), '/api/auth/login/recovery', await firstFactor()).send({
        code,
      })

      expect([ok.status, again.status]).toEqual([204, 401])
      const rows = await context.prisma.recoveryCode.findMany({ where: { userId: account.userId } })
      expect(rows.filter((row) => row.usedAt !== null)).toHaveLength(1)
      expect(rows.find((row) => row.hash === hashToken(code.toUpperCase()))?.usedAt).not.toBeNull()
    })

    it('refuse un compte désactivé entre les deux étapes', async () => {
      const cookie = await withFirstFactor()
      await context.prisma.user.update({
        where: { id: account.userId },
        data: { status: 'deactivated' },
      })

      const response = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
        code: totpCode(account.secret),
      })

      expect(response.status).toBe(401)
      expect(await sessionKeys()).toEqual([])
    })
  })
})
