import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp, seedActiveAccount } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { accountRequest, addPasskey, signInWithTotp } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'account-passkeys@example.test'

describe("clés d'accès du compte connecté", () => {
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

  const signedIn = async (email = EMAIL): Promise<{ session: string; userId: string }> => {
    const account = await seedActiveAccount(context, email)

    return { session: await signInWithTotp(context, account), userId: account.userId }
  }

  it('refuse les quatre routes sans session', async () => {
    const list = await request(server()).get('/api/account/passkeys')
    const options = await request(server())
      .post('/api/account/passkeys/options')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
    const verify = await request(server())
      .post('/api/account/passkeys/verify')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
      .send({})
    const remove = await request(server())
      .delete('/api/account/passkeys/00000000-0000-7000-8000-000000000000')
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)

    expect([list.status, options.status, verify.status, remove.status]).toEqual([
      401, 401, 401, 401,
    ])
  })

  it('ajoute, liste puis retire une clé, sans exposer la clé publique ni son identifiant', async () => {
    const { session, userId } = await signedIn()
    const authenticator = new SoftwareAuthenticator()

    const added = await addPasskey(context, session, authenticator, 'Clé du bureau')
    const listed = await request(server()).get('/api/account/passkeys').set('Cookie', session)

    expect(added.status).toBe(201)
    expect(added.body).toMatchObject({ name: 'Clé du bureau', transports: ['internal'] })
    expect(listed.body).toHaveLength(1)
    expect(JSON.stringify(listed.body)).not.toContain(authenticator.credentialId)
    expect(Object.keys(listed.body[0]).sort()).toEqual([
      'createdAt',
      'id',
      'lastUsedAt',
      'name',
      'transports',
    ])
    const stored = await context.prisma.webauthnCredential.findFirstOrThrow({ where: { userId } })
    expect([stored.credentialId, stored.counter]).toEqual([authenticator.credentialId, 0n])

    const removed = await accountRequest(
      context,
      'delete',
      `/api/account/passkeys/${added.body.id}`,
      session,
    )

    expect(removed.status).toBe(204)
    expect(await context.prisma.webauthnCredential.count({ where: { userId } })).toBe(0)
    const actions = (await context.prisma.auditEvent.findMany({ where: { actorId: userId } })).map(
      (event) => event.action,
    )
    expect(actions).toEqual(
      expect.arrayContaining(['account.passkey.added', 'account.passkey.removed']),
    )
  })

  it("renomme une clé de l'appelant, sans mot de passe, et journalise ; la clé d'un autre est inconnue (404)", async () => {
    const mine = await signedIn()
    const other = await signedIn('account-rename-other@example.test')
    const added = await addPasskey(context, mine.session, new SoftwareAuthenticator(), 'Ancien nom')
    const theirs = await addPasskey(
      context,
      other.session,
      new SoftwareAuthenticator(),
      'Pas touche',
    )
    const path = (id: string): string => `/api/account/passkeys/${id}`

    const renamed = await call(context, 'patch', path(added.body.id), mine.session).send({
      name: '  Nouveau nom  ',
    })
    const foreign = await call(context, 'patch', path(theirs.body.id), mine.session).send({
      name: 'Volé',
    })
    const malformed = await call(context, 'patch', path('pas-un-uuid'), mine.session).send({
      name: 'x',
    })
    const empty = await call(context, 'patch', path(added.body.id), mine.session).send({
      name: '   ',
    })
    const unknownField = await call(context, 'patch', path(added.body.id), mine.session).send({
      name: 'ok',
      id: 'autre',
    })

    expect(renamed.status).toBe(204)
    expect([foreign.status, malformed.status]).toEqual([404, 404])
    expect([empty.status, unknownField.status]).toEqual([400, 400])
    expect(
      (await request(server()).get('/api/account/passkeys').set('Cookie', mine.session)).body[0]
        .name,
    ).toBe('Nouveau nom')
    expect(
      (
        await context.prisma.webauthnCredential.findFirstOrThrow({
          where: { userId: other.userId },
        })
      ).name,
    ).toBe('Pas touche')
    expect(
      await context.prisma.auditEvent.count({
        where: { actorId: mine.userId, action: 'account.passkey.renamed' },
      }),
    ).toBe(1)
  })

  it('refuse une inscription dont le défi manque, a servi ou ne correspond pas', async () => {
    const { session } = await signedIn()
    const authenticator = new SoftwareAuthenticator()

    const noChallenge = await accountRequest(
      context,
      'post',
      '/api/account/passkeys/verify',
      session,
    ).send({
      response: authenticator.register({ challenge: 'AAAA' }),
    })
    const options = await accountRequest(context, 'post', '/api/account/passkeys/options', session)
    const wrong = await accountRequest(
      context,
      'post',
      '/api/account/passkeys/verify',
      session,
    ).send({
      response: authenticator.register(options.body, { challenge: 'AAAA' }),
    })
    // Le défi est consommé par la tentative ratée : même une réponse correcte ne passe plus.
    const replayed = await accountRequest(
      context,
      'post',
      '/api/account/passkeys/verify',
      session,
    ).send({
      response: authenticator.register(options.body),
    })

    expect([noChallenge.status, wrong.status, replayed.status]).toEqual([400, 400, 400])
    expect(await context.prisma.webauthnCredential.count()).toBe(0)
  })

  it("refuse une mauvaise origine, une vérification de l'utilisateur absente et un autre identifiant de partie", async () => {
    const { session } = await signedIn()
    const cases = [
      { authenticator: new SoftwareAuthenticator(), tampering: { origin: 'https://evil.example' } },
      { authenticator: new SoftwareAuthenticator(), tampering: { userVerified: false } },
      { authenticator: new SoftwareAuthenticator('evil.example'), tampering: {} },
    ]

    for (const { authenticator, tampering } of cases) {
      const options = await accountRequest(
        context,
        'post',
        '/api/account/passkeys/options',
        session,
      )
      const response = await accountRequest(
        context,
        'post',
        '/api/account/passkeys/verify',
        session,
      ).send({
        response: authenticator.register(options.body, tampering),
      })
      expect(response.status, JSON.stringify(tampering)).toBe(400)
    }
    expect(await context.prisma.webauthnCredential.count()).toBe(0)
  })

  it('ne lie pas un défi à une autre session du même compte', async () => {
    const account = await seedActiveAccount(context, EMAIL)
    const first = await signInWithTotp(context, account)
    const second = await signInWithTotp(context, account, 1)
    const authenticator = new SoftwareAuthenticator()
    const options = await accountRequest(context, 'post', '/api/account/passkeys/options', first)

    const response = await accountRequest(
      context,
      'post',
      '/api/account/passkeys/verify',
      second,
    ).send({
      response: authenticator.register(options.body),
    })

    expect(response.status).toBe(400)
  })

  it('refuse un identifiant de clé déjà enregistré, sur le même compte ou sur un autre', async () => {
    const mine = await signedIn()
    const other = await signedIn('account-other@example.test')
    const authenticator = new SoftwareAuthenticator()
    expect((await addPasskey(context, mine.session, authenticator)).status).toBe(201)

    const sameAccount = await addPasskey(context, mine.session, authenticator)
    const otherAccount = await addPasskey(context, other.session, authenticator)

    expect([sameAccount.status, otherAccount.status]).toEqual([409, 409])
    expect(await context.prisma.webauthnCredential.count()).toBe(1)
  })

  it("répond 404 pour la clé d'un autre compte, une clé inconnue et un identifiant mal formé", async () => {
    const mine = await signedIn()
    const other = await signedIn('account-other@example.test')
    const theirs = await addPasskey(context, other.session, new SoftwareAuthenticator())

    const results = []
    for (const id of [theirs.body.id, '00000000-0000-7000-8000-000000000000', 'pas-un-uuid']) {
      results.push(
        (await accountRequest(context, 'delete', `/api/account/passkeys/${id}`, mine.session))
          .status,
      )
    }

    expect(results).toEqual([404, 404, 404])
    expect(await context.prisma.webauthnCredential.count({ where: { userId: other.userId } })).toBe(
      1,
    )
  })

  it("refuse en 409 de retirer le dernier second facteur, et l'accepte tant qu'un autre reste", async () => {
    const { session, userId } = await signedIn()
    const first = await addPasskey(context, session, new SoftwareAuthenticator())
    const second = await addPasskey(context, session, new SoftwareAuthenticator())
    await context.prisma.totpCredential.delete({ where: { userId } })

    const removeFirst = await accountRequest(
      context,
      'delete',
      `/api/account/passkeys/${first.body.id}`,
      session,
    )
    const removeLast = await accountRequest(
      context,
      'delete',
      `/api/account/passkeys/${second.body.id}`,
      session,
    )

    expect([removeFirst.status, removeLast.status]).toEqual([204, 409])
    expect(await context.prisma.webauthnCredential.count({ where: { userId } })).toBe(1)
  })

  it("retire la seule clé quand l'authentificateur reste confirmé", async () => {
    const { session } = await signedIn()
    const added = await addPasskey(context, session, new SoftwareAuthenticator())

    const removed = await accountRequest(
      context,
      'delete',
      `/api/account/passkeys/${added.body.id}`,
      session,
    )

    expect(removed.status).toBe(204)
  })

  it("ne journalise ni défi ni clé publique dans l'audit", async () => {
    const { session } = await signedIn()
    const authenticator = new SoftwareAuthenticator()
    await addPasskey(context, session, authenticator)
    const stored = await context.prisma.webauthnCredential.findFirstOrThrow()

    const events = JSON.stringify(await context.prisma.auditEvent.findMany())

    expect(events).not.toContain(authenticator.credentialId)
    expect(events).not.toContain(Buffer.from(stored.publicKey).toString('base64url'))
  })

  const bare = (method: 'post' | 'delete', path: string, session: string) =>
    request(server())
      [method](path)
      .set('X-Jalon-CSRF', '1')
      .set('Origin', TEST_APP_ORIGIN)
      .set('Cookie', session)

  it("exige le mot de passe actuel pour commencer l'ajout d'une clé", async () => {
    const { session, userId } = await signedIn()

    const noPassword = await bare('post', '/api/account/passkeys/options', session)
    const wrong = await accountRequest(
      context,
      'post',
      '/api/account/passkeys/options',
      session,
      'pas le bon mot de passe',
    )

    expect([noPassword.status, wrong.status]).toEqual([400, 403])
    expect(await context.prisma.webauthnCredential.count({ where: { userId } })).toBe(0)
  })

  it('exige le mot de passe actuel pour retirer une clé', async () => {
    const { session, userId } = await signedIn()
    const added = await addPasskey(context, session, new SoftwareAuthenticator())
    const path = `/api/account/passkeys/${added.body.id}`

    const noPassword = await bare('delete', path, session)
    const wrong = await accountRequest(context, 'delete', path, session, 'pas le bon mot de passe')

    expect([noPassword.status, wrong.status]).toEqual([400, 403])
    expect(await context.prisma.webauthnCredential.count({ where: { userId } })).toBe(1)
  })
})
