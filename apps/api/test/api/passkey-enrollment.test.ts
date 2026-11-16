import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp, csrfPost, seedActiveAccount } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  startAndConfirm as startAndConfirmFor,
  withPassword as withPasswordFor,
} from '../support/enrollment.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import type { Tampering } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe("enrôlement par clé d'accès", () => {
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

  const options = (cookie: string): ReturnType<typeof csrfPost> =>
    csrfPost(server(), '/api/auth/enrollment/passkey/options', cookie)

  const verify = (cookie: string, response: unknown): ReturnType<typeof csrfPost> =>
    csrfPost(server(), '/api/auth/enrollment/passkey/verify', cookie).send({ response })

  const complete = (cookie: string): ReturnType<typeof csrfPost> =>
    csrfPost(server(), '/api/auth/enrollment/complete', cookie).send({ acknowledged: true })

  it('active un compte avec une clé seule : dix codes de secours, puis session', async () => {
    const { cookie } = await withPasswordFor(context)
    const authenticator = new SoftwareAuthenticator()
    const challenge = await options(cookie)
    expect(challenge.status).toBe(200)
    expect(challenge.body.rp).toEqual({ name: 'Jalon', id: 'localhost' })
    expect(challenge.body.authenticatorSelection).toMatchObject({ userVerification: 'required' })
    expect(challenge.body.attestation).toBe('none')

    const verified = await verify(cookie, authenticator.register(challenge.body))
    const done = await complete(cookie)

    expect(verified.status).toBe(200)
    expect(verified.body.recoveryCodes).toHaveLength(10)
    expect(done.status).toBe(200)
    expect(String(done.headers['set-cookie'])).toMatch(/jalon_sid=/)
    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'enrollment@example.test' },
    })
    expect(user.status).toBe('active')
    expect(await context.prisma.webauthnCredential.count({ where: { userId: user.id } })).toBe(1)
  })

  it("refuse la fin de l'enrôlement tant qu'aucun second facteur n'est confirmé", async () => {
    const { cookie } = await withPasswordFor(context)

    const early = await complete(cookie)
    await options(cookie)
    const unconfirmed = await complete(cookie)

    expect([early.status, unconfirmed.status]).toEqual([409, 409])
  })

  it('délivre les codes de secours une seule fois, par le premier facteur confirmé', async () => {
    const { cookie } = await withPasswordFor(context)
    const challenge = await options(cookie)
    const first = await verify(cookie, new SoftwareAuthenticator().register(challenge.body))
    const { codes } = await startAndConfirmFor(context, cookie)

    expect(first.body.recoveryCodes).toHaveLength(10)
    expect(codes).toEqual([])
    expect((await complete(cookie)).status).toBe(200)
  })

  it('accepte la fin après un authentificateur puis une clé, sans nouveaux codes', async () => {
    const { cookie } = await withPasswordFor(context)
    const { codes } = await startAndConfirmFor(context, cookie)
    const challenge = await options(cookie)
    const added = await verify(cookie, new SoftwareAuthenticator().register(challenge.body))

    expect(codes).toHaveLength(10)
    expect(added.body.recoveryCodes).toEqual([])
  })

  describe('refus', () => {
    const refused: [string, Tampering, string?][] = [
      ['une mauvaise origine', { origin: 'https://evil.example' }],
      ['un défi qui ne correspond pas', { challenge: 'AAAA' }],
      ["une vérification de l'utilisateur absente", { userVerified: false }],
    ]

    it.each(refused)('refuse %s', async (_label, tampering) => {
      const { cookie } = await withPasswordFor(context)
      const challenge = await options(cookie)

      const response = await verify(
        cookie,
        new SoftwareAuthenticator().register(challenge.body, tampering),
      )

      expect(response.status).toBe(400)
      expect(await context.prisma.webauthnCredential.count()).toBe(0)
      expect((await complete(cookie)).status).toBe(409)
    })

    it('refuse un autre identifiant de partie de confiance', async () => {
      const { cookie } = await withPasswordFor(context)
      const challenge = await options(cookie)

      const response = await verify(
        cookie,
        new SoftwareAuthenticator('evil.example').register(challenge.body),
      )

      expect(response.status).toBe(400)
    })

    it('refuse de rejouer un défi, même avec une réponse valable', async () => {
      const { cookie } = await withPasswordFor(context)
      const authenticator = new SoftwareAuthenticator()
      const challenge = await options(cookie)
      const response = authenticator.register(challenge.body)

      const first = await verify(cookie, response)
      const replay = await verify(cookie, response)

      expect([first.status, replay.status]).toEqual([200, 400])
      expect(await context.prisma.webauthnCredential.count()).toBe(1)
    })

    it("refuse une vérification sans options préalables, sans état en attente et d'une autre étape", async () => {
      const { cookie } = await withPasswordFor(context)
      const account = await seedActiveAccount(context, 'stage@example.test')
      const login = await csrfPost(server(), '/api/auth/login').send({
        email: account.email,
        password: 'une phrase de passe assez rare 7!',
      })
      const loginCookie = String(login.headers['set-cookie']).split(';')[0]!
      const body = new SoftwareAuthenticator().register({ challenge: 'AAAA' })

      const noOptions = await verify(cookie, body)
      const noPending = await csrfPost(server(), '/api/auth/enrollment/passkey/verify').send({
        response: body,
      })
      const wrongStage = await options(loginCookie)

      expect([noOptions.status, noPending.status, wrongStage.status]).toEqual([400, 401, 401])
    })

    it('refuse un identifiant de clé déjà pris par un autre compte', async () => {
      const authenticator = new SoftwareAuthenticator()
      const other = await seedActiveAccount(context, 'holder@example.test')
      await context.prisma.webauthnCredential.create({
        data: {
          userId: other.userId,
          credentialId: authenticator.credentialId,
          publicKey: new Uint8Array(65),
          name: 'Clé existante',
        },
      })
      const { cookie } = await withPasswordFor(context)
      const challenge = await options(cookie)

      const response = await verify(cookie, authenticator.register(challenge.body))

      expect(response.status).toBe(409)
      expect(await context.prisma.webauthnCredential.count()).toBe(1)
    })

    it('compte les essais contre la limite par état en attente', async () => {
      const { cookie } = await withPasswordFor(context)
      const statuses: number[] = []

      for (let attempt = 0; attempt < 6; attempt += 1) {
        const challenge = await options(cookie)
        statuses.push(
          (
            await verify(
              cookie,
              new SoftwareAuthenticator().register(challenge.body, { userVerified: false }),
            )
          ).status,
        )
      }

      expect(statuses).toEqual([400, 400, 400, 400, 400, 429])
    })
  })
})
