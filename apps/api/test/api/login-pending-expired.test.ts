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
import { addPasskey, firstFactorFor, signInWithTotp } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'expiry@example.test'
const NEUTRAL = { statusCode: 401, message: 'Authentification requise.' }
const EXPIRED = { ...NEUTRAL, reason: 'pending_expired' }
const BOGUS_COOKIE = `jalon_pending=${'z'.repeat(43)}`

describe('expiration de la seconde étape de connexion', () => {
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

  /** Étape du mot de passe accomplie, puis état en attente supprimé : le cookie reste, l'état a disparu. */
  const expiredCookie = async (): Promise<string> => {
    const { cookie } = await firstFactorFor(context, EMAIL)
    await Promise.all(
      (await context.valkey.client.keys('jalon:pending:*')).map((key) =>
        context.valkey.client.del(key),
      ),
    )

    return cookie
  }

  describe('authentificateur et code de secours', () => {
    it('répond 401 avec le motif sans cookie, avec un état inconnu et avec un état expiré', async () => {
      const account = await seedActiveAccount(context, EMAIL)
      const expired = await expiredCookie()

      for (const path of ['/api/auth/login/totp', '/api/auth/login/recovery']) {
        const code = path.endsWith('totp') ? totpCode(account.secret) : account.recoveryCodes[0]
        for (const cookie of [undefined, BOGUS_COOKIE, expired]) {
          const response = await csrfPost(server(), path, cookie).send({ code })
          expect([response.status, response.body]).toEqual([401, EXPIRED])
        }
      }
    })

    it('garde la 401 sans motif pour un code faux et pour un compte désactivé', async () => {
      const account = await seedActiveAccount(context, EMAIL)
      const { cookie } = await firstFactorFor(context, EMAIL)
      const right = totpCode(account.secret)

      const wrong = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
        code: right === '000000' ? '111111' : '000000',
      })
      await context.prisma.user.update({
        where: { id: account.userId },
        data: { status: 'deactivated' },
      })
      const deactivated = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
        code: right,
      })

      expect([wrong.status, wrong.body]).toEqual([401, NEUTRAL])
      expect([deactivated.status, deactivated.body]).toEqual([401, NEUTRAL])
    })

    it('garde la 401 sans motif pour un mauvais mot de passe', async () => {
      await seedActiveAccount(context, EMAIL)

      const response = await csrfPost(server(), '/api/auth/login').send({
        email: EMAIL,
        password: `${PASSWORD}-faux`,
      })

      expect([response.status, response.body]).toEqual([401, NEUTRAL])
      expect(cookiePair(response, 'jalon_pending')).toBeNull()
    })
  })

  describe("clé d'accès", () => {
    const withPasskey = async (): Promise<SoftwareAuthenticator> => {
      const account = await seedActiveAccount(context, EMAIL)
      const authenticator = new SoftwareAuthenticator()
      await addPasskey(context, await signInWithTotp(context, account), authenticator)

      return authenticator
    }

    it('répond 401 avec le motif aux options et à la vérification sans état en attente', async () => {
      const authenticator = await withPasskey()
      const expired = await expiredCookie()
      const assertion = authenticator.assert({ challenge: 'AAAA' })

      for (const cookie of [undefined, BOGUS_COOKIE, expired]) {
        const options = await csrfPost(server(), '/api/auth/login/passkey/options', cookie)
        const verify = await csrfPost(server(), '/api/auth/login/passkey/verify', cookie).send({
          response: assertion,
        })
        expect([options.status, options.body]).toEqual([401, EXPIRED])
        expect([verify.status, verify.body]).toEqual([401, EXPIRED])
      }
    })

    it('garde la 401 sans motif pour une réponse de clé refusée', async () => {
      const authenticator = await withPasskey()
      const { cookie } = await firstFactorFor(context, EMAIL)
      const challenge = await csrfPost(server(), '/api/auth/login/passkey/options', cookie)

      const response = await csrfPost(server(), '/api/auth/login/passkey/verify', cookie).send({
        response: authenticator.assert(challenge.body, { challenge: 'AAAA' }),
      })

      expect([response.status, response.body]).toEqual([401, NEUTRAL])
    })
  })
})
