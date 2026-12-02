import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  authorize,
  binderOf,
  clearRateLimits,
  decide,
  listenAsOrigin,
  LOOPBACK_REDIRECT,
  openRequest,
  pkce,
  purgeOAuth,
  register,
  requestIdOf,
} from '../support/oauth.js'
import { person, purgePeople } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@oauthauthorize.example.com'

/** La page d'erreur de Jalon vers laquelle part une demande dont le client, le retour ou le type sont invalides. */
const errorPage = (baseUrl: string): string => `${baseUrl}/assistant/autoriser?erreur=demande`

describe("demande d'autorisation et écran de consentement", () => {
  let context: AccountsContext
  let baseUrl: string
  let alice: Person
  let bruno: Person
  let clientId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
    alice = await person(context, `alice${SUFFIX}`)
    bruno = await person(context, `bruno${SUFFIX}`)
    clientId = await register(context)
  })

  beforeEach(async () => {
    await clearRateLimits(context)
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX)
    await context.app.close()
  })

  const location = (response: request.Response): URL =>
    new URL(response.headers['location'] as string)

  it('un client inconnu ou une adresse de retour non inscrite mènent à la même page de Jalon, jamais au client', async () => {
    const { challenge } = pkce()
    const unknown = await authorize(context, baseUrl, {
      client_id: 'inconnu',
      code_challenge: challenge,
    })
    const other = await authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: challenge,
      redirect_uri: 'https://attaquant.example.com/callback',
    })
    const missing = await authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: challenge,
      redirect_uri: undefined,
    })
    const otherPath = await authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: challenge,
      redirect_uri: 'http://127.0.0.1:8765/autre',
    })

    for (const response of [unknown, other, missing, otherPath]) {
      expect(response.status).toBe(302)
      expect(response.headers['location']).toBe(errorPage(baseUrl))
      expect(response.headers['set-cookie']).toBeUndefined()
    }
  })

  it("le port d'une adresse de boucle locale peut varier, rien d'autre", async () => {
    const { challenge } = pkce()
    const response = await authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: challenge,
      redirect_uri: 'http://127.0.0.1:40123/callback',
    })

    expect(location(response).pathname).toBe('/assistant/autoriser')
  })

  it.each([
    ['sans défi PKCE', { code_challenge: undefined }, 'invalid_request'],
    ['avec la méthode plain', { code_challenge_method: 'plain' }, 'invalid_request'],
    ['sans méthode', { code_challenge_method: undefined }, 'invalid_request'],
    ['avec un défi mal formé', { code_challenge: 'court' }, 'invalid_request'],
    ['sans ressource', { resource: undefined }, 'invalid_target'],
    [
      'pour une autre ressource',
      { resource: 'https://autre.example.com/api/mcp' },
      'invalid_target',
    ],
    ['pour un autre chemin', { resource: 'PLACEHOLDER/api/v1' }, 'invalid_target'],
  ])('refuse une demande %s, par le retour du client', async (_label, params, error) => {
    const { challenge } = pkce()
    const fixed = Object.fromEntries(
      Object.entries(params).map(([name, value]) => [name, value?.replace('PLACEHOLDER', baseUrl)]),
    )
    const response = await authorize(context, baseUrl, {
      client_id: clientId,
      code_challenge: challenge,
      ...fixed,
    })
    const back = location(response)

    expect(back.origin + back.pathname).toBe(LOOPBACK_REDIRECT)
    expect(back.searchParams.get('error')).toBe(error)
    expect(back.searchParams.get('state')).toBe('etat-42')
    expect(back.searchParams.get('iss')).toBe(baseUrl)
    expect(back.searchParams.get('code')).toBeNull()
  })

  it("garde la demande côté serveur : l'adresse de l'écran ne porte que son identifiant", async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const keys = await context.valkey.client.keys('jalon:oauth-request:*')

    expect(opened.id).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(keys.some((key) => key.includes(opened.id))).toBe(false)
    expect(opened.binder).toMatch(/^jalon_sid_oauth=[A-Za-z0-9_-]{43}$/)
  })

  it('demande une session complète : un anonyme ou un état en attente ne voient rien et ne décident rien', async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const anonymous = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', opened.binder)
    const pending = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `jalon_pending=${'p'.repeat(43)}; ${opened.binder}`)
    const decision = await request(context.server())
      .post(`/api/assistants/requests/${opened.id}/decision`)
      .set('X-Jalon-CSRF', '1')
      .set('Origin', baseUrl)
      .set('Cookie', opened.binder)
      .send({ approve: true, access: 'read' })

    expect([anonymous.status, pending.status, decision.status]).toEqual([401, 401, 401])
  })

  it("lie la demande au navigateur qui l'a ouverte : un autre navigateur, même connecté, ne la trouve pas", async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const elsewhere = await openRequest(context, baseUrl, clientId)
    const view = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `${bruno.cookie}; ${elsewhere.binder}`)
    const noBinder = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', bruno.cookie)
    const steal = await decide(context, bruno, elsewhere.binder, opened.id, {
      approve: true,
      access: 'read',
    })

    expect([view.status, noBinder.status, steal.status]).toEqual([404, 404, 404])
    expect(view.body).toEqual({ statusCode: 404, message: 'Introuvable.' })
  })

  it("refuse une décision sans la protection CSRF de l'application, ou d'une autre origine", async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const path = `/api/assistants/requests/${opened.id}/decision`
    const cookie = `${alice.cookie}; ${opened.binder}`
    const noHeader = await request(context.server())
      .post(path)
      .set('Origin', baseUrl)
      .set('Cookie', cookie)
      .send({ approve: true, access: 'read' })
    const foreign = await request(context.server())
      .post(path)
      .set('X-Jalon-CSRF', '1')
      .set('Origin', 'https://attaquant.example.com')
      .set('Cookie', cookie)
      .send({ approve: true, access: 'read' })

    expect([noHeader.status, foreign.status]).toEqual([403, 403])
    // La demande vit encore : la vraie décision passe.
    expect(
      (await decide(context, alice, opened.binder, opened.id, { approve: false })).status,
    ).toBe(200)
  })

  it('un refus rend access_denied au client, avec state et iss, et la demande ne sert plus', async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const refused = await decide(context, alice, opened.binder, opened.id, { approve: false })
    const back = new URL(refused.body.redirect as string)
    const again = await decide(context, alice, opened.binder, opened.id, {
      approve: true,
      access: 'read',
    })

    expect(back.searchParams.get('error')).toBe('access_denied')
    expect(back.searchParams.get('state')).toBe('etat-42')
    expect(back.searchParams.get('iss')).toBe(baseUrl)
    expect(again.status).toBe(404)
    const audit = await context.prisma.auditEvent.findFirst({
      where: { action: 'oauth.refuse', actorId: alice.id },
    })
    expect(audit?.data).toMatchObject({ client: 'Assistant de test', clientId })
  })

  it("n'offre pas l'écriture à un client qui n'a demandé que la lecture", async () => {
    const opened = await openRequest(context, baseUrl, clientId, { scope: 'mcp:read' })
    const view = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `${alice.cookie}; ${opened.binder}`)
    const write = await decide(context, alice, opened.binder, opened.id, {
      approve: true,
      access: 'write',
    })

    expect(view.body.offersWrite).toBe(false)
    expect(write.status).toBe(400)
  })

  it('refuse des limites hors de ce que la personne lit, et une sélection vide', async () => {
    const opened = await openRequest(context, baseUrl, clientId)
    const outside = await decide(context, alice, opened.binder, opened.id, {
      approve: true,
      access: 'read',
      projects: ['00000000-0000-7000-8000-000000000009'],
    })
    const empty = await decide(context, alice, opened.binder, opened.id, {
      approve: true,
      access: 'read',
      projects: [],
      spaces: [],
    })

    expect([outside.status, empty.status]).toEqual([400, 400])
  })

  it("montre le nom déclaré et la date d'inscription du client, en JSON", async () => {
    const before = Date.now()
    const fresh = await register(context, { client_name: 'Assistant récent' })
    const opened = await openRequest(context, baseUrl, fresh)
    const view = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `${alice.cookie}; ${opened.binder}`)

    expect(view.body.client.name).toBe('Assistant récent')
    expect(Date.parse(view.body.client.registeredAt as string)).toBeGreaterThanOrEqual(
      before - 1000,
    )
    expect(view.headers['content-type']).toMatch(/application\/json/)
  })

  it('une demande dont le client a disparu depuis ne se montre plus', async () => {
    const gone = await register(context)
    const opened = await openRequest(context, baseUrl, gone)
    await context.prisma.oAuthClient.deleteMany({ where: { clientId: gone } })
    const view = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `${alice.cookie}; ${opened.binder}`)

    expect(view.status).toBe(404)
  })

  it('un même navigateur garde son témoin pour une seconde demande', async () => {
    const first = await openRequest(context, baseUrl, clientId)
    const { challenge } = pkce()
    const second = await authorize(
      context,
      baseUrl,
      { client_id: clientId, code_challenge: challenge },
      first.binder,
    )

    expect(binderOf(second)).toBe(first.binder)
    expect(requestIdOf(second)).not.toBe(first.id)
  })
})
