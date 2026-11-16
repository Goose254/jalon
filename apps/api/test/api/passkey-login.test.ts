import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  seedActiveAccount,
} from '../support/accounts.js'
import type { AccountsContext, SeededAccount } from '../support/accounts.js'
import { addPasskey, firstFactorFor, signInWithTotp } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import type { AssertionTampering } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'passkey-login@example.test'
const GENERIC_401 = { statusCode: 401, message: 'Authentification requise.' }

describe("connexion par clé d'accès", () => {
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

  /** Compte avec une clé inscrite ; l'authentificateur logiciel est rendu pour signer les connexions. */
  const withPasskey = async (
    email = EMAIL,
  ): Promise<{ account: SeededAccount; authenticator: SoftwareAuthenticator }> => {
    const account = await seedActiveAccount(context, email)
    const authenticator = new SoftwareAuthenticator()
    await addPasskey(context, await signInWithTotp(context, account), authenticator)
    // Les sessions ouvertes pour préparer le compte ne comptent pas dans les contrôles.
    const leftovers = await sessionKeys()
    await Promise.all(leftovers.map((key) => context.valkey.client.del(key)))

    return { account, authenticator }
  }

  const options = (cookie: string): request.Test =>
    csrfPost(server(), '/api/auth/login/passkey/options', cookie)

  const verify = (cookie: string, response: unknown): request.Test =>
    csrfPost(server(), '/api/auth/login/passkey/verify', cookie).send({ response })

  /** Étape du mot de passe, options, puis réponse signée avec les altérations demandées. */
  const attempt = async (
    email: string,
    authenticator: SoftwareAuthenticator,
    tampering: AssertionTampering = {},
  ): Promise<request.Response> => {
    const { cookie } = await firstFactorFor(context, email)
    const challenge = await options(cookie)

    return verify(cookie, authenticator.assert(challenge.body, tampering))
  }

  const sessionKeys = (): Promise<string[]> => context.valkey.client.keys('jalon:session:*')

  describe('premier facteur', () => {
    it('liste les seconds facteurs que le compte possède vraiment', async () => {
      await withPasskey()
      const totpOnly = await seedActiveAccount(context, 'totp-only@example.test')
      const passkeyOnly = await seedActiveAccount(context, 'passkey-only@example.test')
      await context.prisma.totpCredential.delete({ where: { userId: passkeyOnly.userId } })
      await context.prisma.webauthnCredential.create({
        data: {
          userId: passkeyOnly.userId,
          credentialId: 'AAAA',
          publicKey: new Uint8Array(65),
          name: 'Clé',
        },
      })

      expect((await firstFactorFor(context, EMAIL)).factors).toEqual([
        'totp',
        'passkey',
        'recovery',
      ])
      expect((await firstFactorFor(context, totpOnly.email)).factors).toEqual(['totp', 'recovery'])
      expect((await firstFactorFor(context, passkeyOnly.email)).factors).toEqual([
        'passkey',
        'recovery',
      ])
    })

    it('répond la même 401 générique pour un compte inconnu, un mauvais mot de passe et un compte sans second facteur', async () => {
      const bare = await seedActiveAccount(context, 'bare@example.test')
      await context.prisma.totpCredential.delete({ where: { userId: bare.userId } })
      await seedActiveAccount(context, EMAIL)

      const responses = [
        await csrfPost(server(), '/api/auth/login').send({
          email: 'nobody@example.test',
          password: PASSWORD,
        }),
        await csrfPost(server(), '/api/auth/login').send({
          email: EMAIL,
          password: 'un mauvais mot de passe 12',
        }),
        await csrfPost(server(), '/api/auth/login').send({ email: bare.email, password: PASSWORD }),
      ]

      for (const response of responses) {
        expect([response.status, response.body]).toEqual([401, GENERIC_401])
        expect(response.headers['set-cookie']).toBeUndefined()
      }
    })
  })

  it("ouvre la session avec une clé, enregistre le compteur et détruit l'état en attente", async () => {
    const { account, authenticator } = await withPasskey()

    const response = await attempt(EMAIL, authenticator)

    expect(response.status).toBe(204)
    const session = cookiePair(response, 'jalon_sid')!
    expect((await request(server()).get('/api/auth/me').set('Cookie', session)).body.email).toBe(
      EMAIL,
    )
    expect(await context.valkey.client.keys('jalon:pending:*')).toEqual([])
    const stored = await context.prisma.webauthnCredential.findFirstOrThrow({
      where: { userId: account.userId },
    })
    expect([stored.counter, stored.lastUsedAt === null]).toEqual([1n, false])
    const actions = (
      await context.prisma.auditEvent.findMany({ where: { actorId: account.userId } })
    ).map((event) => event.action)
    expect(actions).toContain('auth.passkey.success')
  })

  it('accepte un authentificateur dont le compteur reste à zéro', async () => {
    const { authenticator } = await withPasskey()

    const first = await attempt(EMAIL, authenticator, { counter: 0 })
    const second = await attempt(EMAIL, authenticator, { counter: 0 })

    expect([first.status, second.status]).toEqual([204, 204])
  })

  describe('refus', () => {
    const refused: [string, AssertionTampering][] = [
      ['une mauvaise origine', { origin: 'https://evil.example' }],
      ['un défi qui ne correspond pas', { challenge: 'AAAA' }],
      ["une vérification de l'utilisateur absente", { userVerified: false }],
    ]

    it.each(refused)('refuse %s, sans session', async (_label, tampering) => {
      const { authenticator } = await withPasskey()

      const response = await attempt(EMAIL, authenticator, tampering)

      expect([response.status, response.body]).toEqual([401, GENERIC_401])
      expect(cookiePair(response, 'jalon_sid')).toBeNull()
      expect(await sessionKeys()).toEqual([])
    })

    it('refuse de rejouer un défi, même avec une réponse valable', async () => {
      const { authenticator } = await withPasskey()
      const { cookie } = await firstFactorFor(context, EMAIL)
      const challenge = await options(cookie)
      const response = authenticator.assert(challenge.body)

      const first = await verify(cookie, response)
      const replay = await verify(cookie, response)

      expect([first.status, replay.status]).toEqual([204, 401])
    })

    it('consomme le défi dès une réponse refusée : la réponse correcte qui suit ne passe plus', async () => {
      const { authenticator } = await withPasskey()
      const { cookie } = await firstFactorFor(context, EMAIL)
      const challenge = await options(cookie)

      const bad = await verify(
        cookie,
        authenticator.assert(challenge.body, { userVerified: false }),
      )
      const good = await verify(cookie, authenticator.assert(challenge.body))

      expect([bad.status, good.status]).toEqual([401, 401])
    })

    it('refuse un compteur qui recule ou stagne, et ne le fait pas reculer', async () => {
      const { account, authenticator } = await withPasskey()
      expect((await attempt(EMAIL, authenticator, { counter: 10 })).status).toBe(204)

      const backwards = await attempt(EMAIL, authenticator, { counter: 4 })
      const equal = await attempt(EMAIL, authenticator, { counter: 10 })

      expect([backwards.status, equal.status]).toEqual([401, 401])
      const stored = await context.prisma.webauthnCredential.findFirstOrThrow({
        where: { userId: account.userId },
      })
      expect(stored.counter).toBe(10n)
    })

    it("refuse la clé d'un autre compte, même enregistrée et valable", async () => {
      const mine = await withPasskey()
      const theirs = await withPasskey('someone-else@example.test')
      const { cookie } = await firstFactorFor(context, mine.account.email)
      const challenge = await options(cookie)

      const response = await verify(cookie, theirs.authenticator.assert(challenge.body))

      expect([response.status, response.body]).toEqual([401, GENERIC_401])
      expect(await sessionKeys()).toEqual([])
      const own = await verify(cookie, mine.authenticator.assert(challenge.body))
      expect(own.status).toBe(401)
    })

    it('refuse une clé inconnue du serveur', async () => {
      await withPasskey()

      const response = await attempt(EMAIL, new SoftwareAuthenticator())

      expect(response.status).toBe(401)
    })

    it("refuse l'identifiant de partie de confiance d'un autre site", async () => {
      const { account } = await withPasskey()
      const stranger = new SoftwareAuthenticator('evil.example')
      await context.prisma.webauthnCredential.create({
        data: {
          userId: account.userId,
          credentialId: stranger.credentialId,
          publicKey: new Uint8Array(65),
          name: 'x',
        },
      })

      expect((await attempt(EMAIL, stranger)).status).toBe(401)
    })

    it("répond 400 aux options d'un compte sans clé, et 401 sans état en attente ou d'une autre étape", async () => {
      const bare = await seedActiveAccount(context, 'bare@example.test')
      const { cookie } = await firstFactorFor(context, bare.email)
      const body = new SoftwareAuthenticator().assert({ challenge: 'AAAA' })

      const noPasskey = await options(cookie)
      const noPending = await csrfPost(server(), '/api/auth/login/passkey/options')
      const noPendingVerify = await csrfPost(server(), '/api/auth/login/passkey/verify').send({
        response: body,
      })
      const bogus = await verify(`jalon_pending=${'z'.repeat(43)}`, body)

      expect([noPasskey.status, noPending.status, noPendingVerify.status, bogus.status]).toEqual([
        400, 401, 401, 401,
      ])
    })

    it('compte les essais de clé contre la limite par état en attente', async () => {
      const { authenticator } = await withPasskey()
      const { cookie } = await firstFactorFor(context, EMAIL)
      const statuses: number[] = []

      for (let tries = 0; tries < 6; tries += 1) {
        const challenge = await options(cookie)
        statuses.push(
          (await verify(cookie, authenticator.assert(challenge.body, { userVerified: false })))
            .status,
        )
      }

      expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
    })

    it('refuse un compte désactivé entre le mot de passe et la clé', async () => {
      const { account, authenticator } = await withPasskey()
      const { cookie } = await firstFactorFor(context, EMAIL)
      const challenge = await options(cookie)
      await context.prisma.user.update({
        where: { id: account.userId },
        data: { status: 'deactivated' },
      })

      const response = await verify(cookie, authenticator.assert(challenge.body))

      expect(response.status).toBe(401)
    })
  })
})
