import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { SessionService } from '../../src/session/session.service.js'
import { captureLogs, cookiePair, PASSWORD } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  redirectPath,
  returnFromProvider,
  signInMethodOf,
  signInWithProvider,
  startLinking,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

const LINKED = '/compte/securite?sso=lie'

describe('rattachement du compte connecté au fournisseur', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  beforeEach(() => {
    context.provider.fault = null
  })

  afterEach(() => cleanOidcData(context))

  const linkedCount = (userId: string): Promise<number> =>
    context.prisma.externalIdentity.count({ where: { userId } })

  const auditOf = (action: string): Promise<{ data: unknown; actorId: string | null }[]> =>
    context.prisma.auditEvent.findMany({ where: { action }, orderBy: { createdAt: 'asc' } })

  it('exige une session et le mot de passe actuel, sans rien créer sinon', async () => {
    const person = await signedIn(context, 'lie@example.test')

    const anonymous = await call(context, 'post', '/api/account/identity/link').send({})
    const missing = await call(context, 'post', '/api/account/identity/link', person.session).send(
      {},
    )
    const wrong = await call(context, 'post', '/api/account/identity/link', person.session).send({
      currentPassword: 'pas le bon mot de passe',
    })

    expect([anonymous.status, missing.status, wrong.status]).toEqual([401, 400, 403])
    expect(cookiePair(wrong, 'jalon_pending')).toBeNull()
    expect(await context.valkey.client.keys('jalon:oidc:*')).toEqual([])
  })

  it("rattache l'identité à l'adresse différente, sans ouvrir de session, et sert la connexion suivante", async () => {
    const person = await signedIn(context, 'local@example.test')
    const logs = await captureLogs(async () => {
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5001', 'professionnelle@example.test'),
      )
      expect(journey.start.status).toBe(200)
      expect(new URL(journey.start.body.url).pathname).toBe('/oauth/authorize')

      const callback = await returnFromProvider(context, journey, [journey.pending, person.session])

      expect(redirectPath(callback)).toBe(LINKED)
      expect(cookiePair(callback, 'jalon_sid')).toBeNull()
    })

    const view = await call(context, 'get', '/api/account/identity', person.session)
    expect(view.body).toEqual({
      linked: { provider: 'gitlab', username: 'user5001', linkedAt: expect.any(String) },
    })
    const [event] = (await auditOf('account.identity_linked')).filter(
      (entry) => entry.actorId === person.userId,
    )
    expect(event).toMatchObject({
      actorId: person.userId,
      data: {
        provider: 'gitlab',
        providerEmail: 'professionnelle@example.test',
        accountEmail: 'local@example.test',
      },
    })
    expect(JSON.stringify(event) + logs).not.toMatch(/jeton-d-acces|code=|code_verifier/)

    const later = await signInWithProvider(context)
    expect(redirectPath(later.callback)).toBe('/')
    expect(await signInMethodOf(context, later.session!)).toBe('gitlab')
    const me = await request(context.server()).get('/api/auth/me').set('Cookie', later.session!)
    expect([me.body.id, me.body.email]).toEqual([person.userId, 'local@example.test'])
  })

  it("refuse une adresse non confirmée par le fournisseur : rien n'est rattaché", async () => {
    const person = await signedIn(context, 'local@example.test')
    context.provider.fault = 'email_unverified'

    const journey = await startLinking(
      context,
      person.session,
      oidcIdentity('5002', 'x@example.test'),
    )
    const callback = await returnFromProvider(context, journey, [journey.pending, person.session])

    expect(redirectPath(callback)).toBe('/compte/securite?sso=adresse')
    expect(await linkedCount(person.userId)).toBe(0)
  })

  it('refuse une identité déjà rattachée à un autre compte, sans rien dire de celui-ci', async () => {
    const other = await signedIn(context, 'autre@example.test')
    await context.prisma.externalIdentity.create({
      data: { userId: other.userId, provider: 'gitlab', subject: '5003', username: 'autre' },
    })
    const person = await signedIn(context, 'local@example.test')

    const journey = await startLinking(
      context,
      person.session,
      oidcIdentity('5003', 'autre@example.test'),
    )
    const callback = await returnFromProvider(context, journey, [journey.pending, person.session])

    expect(redirectPath(callback)).toBe('/compte/securite?sso=pris')
    expect(await linkedCount(person.userId)).toBe(0)
    expect(await linkedCount(other.userId)).toBe(1)
    const failure = (await auditOf('auth.oidc.failure')).at(-1)
    expect(failure?.data).toEqual({ reason: 'identity_taken' })
  })

  it('une identité par compte : un second rattachement est refusé au départ, et au retour si la course est perdue', async () => {
    const person = await signedIn(context, 'local@example.test')
    const first = await startLinking(
      context,
      person.session,
      oidcIdentity('5004', 'a@example.test'),
    )
    const raced = await startLinking(
      context,
      person.session,
      oidcIdentity('5005', 'b@example.test'),
    )
    await returnFromProvider(context, first, [first.pending, person.session])

    const again = await call(context, 'post', '/api/account/identity/link', person.session).send({
      currentPassword: PASSWORD,
    })
    const late = await returnFromProvider(context, raced, [raced.pending, person.session])

    expect(again.status).toBe(409)
    expect(redirectPath(late)).toBe('/compte/securite?sso=echec')
    expect(
      await context.prisma.externalIdentity.findMany({ where: { userId: person.userId } }),
    ).toMatchObject([{ subject: '5004' }])
  })

  describe('liée à la session qui a lancé le départ', () => {
    const NOT_LINKED = '/compte/securite?sso=echec'

    it('refuse le retour sans cookie de session, sans échange de code', async () => {
      const person = await signedIn(context, 'local@example.test')
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5010', 'a@example.test'),
      )
      const exchanges = context.provider.tokenRequests.length

      const callback = await returnFromProvider(context, journey, [journey.pending])

      expect(redirectPath(callback)).toBe(NOT_LINKED)
      expect(context.provider.tokenRequests).toHaveLength(exchanges)
      expect(await linkedCount(person.userId)).toBe(0)
    })

    it("refuse le retour d'une autre session du même compte, et celui d'un autre compte", async () => {
      const person = await signedIn(context, 'local@example.test')
      const secondId = await context.app
        .get(SessionService)
        .create({ userId: person.userId, ip: null, userAgent: null, method: 'local' })
      const stranger = await signedIn(context, 'etranger@example.test')
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5011', 'a@example.test'),
      )
      const exchanges = context.provider.tokenRequests.length

      const sameAccount = await returnFromProvider(context, journey, [
        journey.pending,
        `jalon_sid=${secondId}`,
      ])
      const other = await returnFromProvider(context, journey, [journey.pending, stranger.session])

      expect(redirectPath(sameAccount)).toBe(NOT_LINKED)
      expect(redirectPath(other)).toBe('/connexion?sso=refuse')
      expect(context.provider.tokenRequests).toHaveLength(exchanges)
      expect(await linkedCount(person.userId)).toBe(0)
      expect(await linkedCount(stranger.userId)).toBe(0)
    })

    it("la session d'un autre compte est refusée avec le motif link_session", async () => {
      const person = await signedIn(context, 'local@example.test')
      const stranger = await signedIn(context, 'etranger@example.test')
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5015', 'a@example.test'),
      )

      const other = await returnFromProvider(context, journey, [journey.pending, stranger.session])

      expect(redirectPath(other)).toBe(NOT_LINKED)
      expect((await auditOf('auth.oidc.failure')).at(-1)?.data).toEqual({ reason: 'link_session' })
    })

    it('refuse un état falsifié, et la transaction est détruite', async () => {
      const person = await signedIn(context, 'local@example.test')
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5012', 'a@example.test'),
      )
      const exchanges = context.provider.tokenRequests.length

      const forged = await returnFromProvider(
        context,
        { ...journey, returned: journey.returned.replace(/state=[^&]*/, 'state=forge') },
        [journey.pending, person.session],
      )
      const genuine = await returnFromProvider(context, journey, [journey.pending, person.session])

      expect(redirectPath(forged)).toBe('/connexion?sso=refuse')
      expect(redirectPath(genuine)).toBe('/connexion?sso=refuse')
      expect(context.provider.tokenRequests).toHaveLength(exchanges)
      expect(await linkedCount(person.userId)).toBe(0)
    })

    it('un retour rejoué ne rattache rien de plus', async () => {
      const person = await signedIn(context, 'local@example.test')
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5013', 'a@example.test'),
      )
      await returnFromProvider(context, journey, [journey.pending, person.session])
      const exchanges = context.provider.tokenRequests.length

      const replay = await returnFromProvider(context, journey, [journey.pending, person.session])

      expect(redirectPath(replay)).toBe('/connexion?sso=refuse')
      expect(context.provider.tokenRequests).toHaveLength(exchanges)
    })

    it("la transaction d'un rattachement ne sert pas à ouvrir une session pour une identité déjà connue", async () => {
      const person = await signedIn(context, 'local@example.test')
      const victim = await signedIn(context, 'victime@example.test')
      await context.prisma.externalIdentity.create({
        data: { userId: victim.userId, provider: 'gitlab', subject: '5014', username: 'victime' },
      })
      const journey = await startLinking(
        context,
        person.session,
        oidcIdentity('5014', 'victime@example.test'),
      )

      const callback = await returnFromProvider(context, journey, [journey.pending, person.session])

      expect(cookiePair(callback, 'jalon_sid')).toBeNull()
      expect(redirectPath(callback)).toBe('/compte/securite?sso=pris')
    })
  })

  describe('détachement', () => {
    const linked = async (): Promise<Awaited<ReturnType<typeof signedIn>>> => {
      const person = await signedIn(context, 'local@example.test')
      await context.prisma.externalIdentity.create({
        data: { userId: person.userId, provider: 'gitlab', subject: '5020', username: 'local' },
      })

      return person
    }

    it('retire le lien, le journalise et ferme la voie du fournisseur', async () => {
      const person = await linked()

      const done = await call(context, 'delete', '/api/account/identity', person.session).send({
        currentPassword: PASSWORD,
      })
      const again = await call(context, 'delete', '/api/account/identity', person.session).send({
        currentPassword: PASSWORD,
      })
      const later = await signInWithProvider(context, {
        identity: oidcIdentity('5020', 'local@example.test'),
      })

      expect([done.status, again.status]).toEqual([204, 404])
      expect(await linkedCount(person.userId)).toBe(0)
      expect(
        (await auditOf('account.identity_unlinked')).filter(
          (entry) => entry.actorId === person.userId,
        )[0],
      ).toMatchObject({
        actorId: person.userId,
        data: { provider: 'gitlab' },
      })
      expect(later.session).toBeNull()
      expect(redirectPath(later.callback)).toBe('/connexion?sso=demande')
    })

    it("refuse quand le compte n'aurait plus aucun moyen de se connecter", async () => {
      const person = await linked()
      await context.prisma.totpCredential.deleteMany({ where: { userId: person.userId } })

      const refused = await call(context, 'delete', '/api/account/identity', person.session).send({
        currentPassword: PASSWORD,
      })

      expect(refused.status).toBe(409)
      expect(await linkedCount(person.userId)).toBe(1)
    })
  })
})
