import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import {
  cookiePair,
  createAccountsApp,
  csrfPost,
  PASSWORD,
  seedActiveAccount,
  totpCode,
} from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'limits@example.test'
const TOO_MANY = { statusCode: 429, message: 'Trop de tentatives.' }

describe('limites de débit de la connexion', () => {
  let context: AccountsContext
  const server = (): ReturnType<AccountsContext['server']> => context.server()

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  const attempt = (email: string, secret: string = PASSWORD, forwarded?: string): request.Test => {
    const test = csrfPost(server(), '/api/auth/login')
    if (forwarded !== undefined) {
      test.set('X-Forwarded-For', forwarded)
    }

    return test.send({ email, password: secret })
  }

  it('refuse la onzième tentative depuis une même adresse, quels que soient les comptes visés', async () => {
    const statuses: number[] = []
    for (let index = 0; index < 11; index += 1) {
      statuses.push((await attempt(`inconnu-${index}@example.test`)).status)
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 401, 401, 401, 401, 401, 429])
  })

  it('ignore X-Forwarded-For sans relais de confiance : un client ne choisit pas son adresse', async () => {
    const statuses: number[] = []
    for (let index = 0; index < 11; index += 1) {
      statuses.push(
        (await attempt(`inconnu-${index}@example.test`, PASSWORD, `198.51.100.${index}`)).status,
      )
    }

    expect(statuses.at(-1)).toBe(429)
  })

  it('verrouille le compte après un échec : la tentative suivante, même juste, est refusée en 429', async () => {
    await seedActiveAccount(context, EMAIL)

    const wrong = await attempt(EMAIL, 'un mauvais mot de passe 12')
    const right = await attempt(EMAIL)

    expect([wrong.status, right.status]).toEqual([401, 429])
    expect(cookiePair(right, 'jalon_pending')).toBeNull()
  })

  it("répond le même 429 pour l'adresse, le verrou de compte et l'épuisement des essais de code", async () => {
    await seedActiveAccount(context, EMAIL)
    // Verrou de compte.
    await attempt(EMAIL, 'un mauvais mot de passe 12')
    const locked = await attempt(EMAIL)
    // Essais de code épuisés.
    await flushTestValkey(context.valkey.client)
    const cookie = cookiePair(await attempt(EMAIL), 'jalon_pending')!
    let exhausted = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
      code: '000000',
    })
    for (let index = 0; index < 5; index += 1) {
      exhausted = await csrfPost(server(), '/api/auth/login/totp', cookie).send({ code: '000000' })
    }
    // Adresse.
    await flushTestValkey(context.valkey.client)
    let byAddress = await attempt('x0@example.test')
    for (let index = 1; index < 11; index += 1) {
      byAddress = await attempt(`x${index}@example.test`)
    }

    for (const response of [locked, exhausted, byAddress]) {
      expect([response.status, response.body]).toEqual([429, TOO_MANY])
      expect(response.headers['retry-after']).toBeUndefined()
    }
  })

  it("détruit l'état après 5 codes faux : le bon code n'ouvre plus rien", async () => {
    const account = await seedActiveAccount(context, EMAIL)
    const cookie = cookiePair(await attempt(EMAIL), 'jalon_pending')!
    const wrong = totpCode(account.secret) === '000000' ? '111111' : '000000'
    const statuses: number[] = []
    for (let index = 0; index < 6; index += 1) {
      statuses.push(
        (await csrfPost(server(), '/api/auth/login/totp', cookie).send({ code: wrong })).status,
      )
    }

    const afterwards = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
      code: totpCode(account.secret, 1),
    })
    const viaRecovery = await csrfPost(server(), '/api/auth/login/recovery', cookie).send({
      code: account.recoveryCodes[0],
    })

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
    expect([afterwards.status, viaRecovery.status]).toEqual([401, 401])
    expect(await context.valkey.client.keys('jalon:session:*')).toEqual([])
  })

  it("ne relâche le verrou qu'une fois le second facteur passé", async () => {
    const account = await seedActiveAccount(context, EMAIL)
    const failureKeys = (): Promise<string[]> => context.valkey.client.keys('jalon:rl:fail:*')
    const lockKeys = (): Promise<string[]> => context.valkey.client.keys('jalon:rl:lock:*')
    await attempt(EMAIL, 'un mauvais mot de passe 12')
    expect(await failureKeys()).toHaveLength(1)
    // Le délai du verrou court seul ; on l'écarte sans toucher au compte d'échecs.
    await context.valkey.client.del(...(await lockKeys()))

    const cookie = cookiePair(await attempt(EMAIL), 'jalon_pending')!
    expect(await failureKeys()).toHaveLength(1)
    const done = await csrfPost(server(), '/api/auth/login/totp', cookie).send({
      code: totpCode(account.secret),
    })

    expect(done.status).toBe(204)
    expect(await failureKeys()).toEqual([])
    expect(await lockKeys()).toEqual([])
  })

  it('compte un second facteur raté comme un échec du compte', async () => {
    const account = await seedActiveAccount(context, EMAIL)
    const cookie = cookiePair(await attempt(EMAIL), 'jalon_pending')!
    const wrong = totpCode(account.secret) === '000000' ? '111111' : '000000'

    await csrfPost(server(), '/api/auth/login/totp', cookie).send({ code: wrong })

    expect(await context.valkey.client.keys('jalon:rl:lock:*')).toHaveLength(1)
  })

  describe('panne de Valkey', () => {
    it('refuse la connexion en 503 sans créer ni état ni session', async () => {
      await seedActiveAccount(context, EMAIL)
      vi.spyOn(context.valkey.client, 'multi').mockImplementation(() => {
        throw new Error('Valkey indisponible')
      })
      vi.spyOn(context.valkey.client, 'exists').mockRejectedValue(new Error('Valkey indisponible'))

      const response = await attempt(EMAIL)

      expect([response.status, response.body]).toEqual([
        503,
        { statusCode: 503, message: 'Service indisponible.' },
      ])
      expect(cookiePair(response, 'jalon_pending')).toBeNull()
      vi.restoreAllMocks()
      expect(await context.valkey.client.keys('jalon:*')).toEqual([])
    })

    it("refuse la lecture d'une invitation en 503", async () => {
      vi.spyOn(context.valkey.client, 'multi').mockImplementation(() => {
        throw new Error('Valkey indisponible')
      })

      const response = await request(server()).get(`/api/auth/invitations/${'x'.repeat(43)}`)

      expect(response.status).toBe(503)
    })
  })

  describe("routes d'invitation", () => {
    it('limite à 20 requêtes par adresse, puis répond le même 429', async () => {
      const statuses: number[] = []
      for (let index = 0; index < 21; index += 1) {
        statuses.push(
          (await request(server()).get(`/api/auth/invitations/${'x'.repeat(43)}`)).status,
        )
      }

      expect(statuses.slice(0, 20).every((status) => status === 404)).toBe(true)
      expect(statuses[20]).toBe(429)
      const body = (
        await csrfPost(server(), `/api/auth/invitations/${'x'.repeat(43)}/password`).send({
          password: PASSWORD,
        })
      ).body
      expect(body).toEqual(TOO_MANY)
    })
  })
})
