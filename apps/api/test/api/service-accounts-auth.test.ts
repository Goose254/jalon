import { createHash } from 'node:crypto'

import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { ServiceAccountService } from '../../src/service-accounts/service-account.service.js'
import { generateApiToken, isApiToken } from '../../src/service-accounts/tokens/api-token.format.js'
import { ApiTokenRepo } from '../../src/service-accounts/tokens/api-token.repo.js'
import { ApiTokenService } from '../../src/service-accounts/tokens/api-token.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@saauth.example.test'
const UNAUTHENTICATED = {
  error: { status: 401, reason: 'unauthenticated', message: 'Authentication is required.' },
}

const sha = (value: string): string => createHash('sha256').update(value).digest('hex')

describe("authentification de l'API publique", () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person
  let accountId: string
  let token: string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SAAUTH')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    accountId = await seedServiceAccount(context, admin.id, 'auth')
    await grantToServiceAccount(context, accountId, 'project-member', {
      projectId: world.projectId,
    })
    token = (await issueToken(context, admin.id, accountId)).token
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['SAAUTH'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('accepte le jeton en Bearer, sans en-tête CSRF ni origine', async () => {
    const response = await v1(context, 'get', '/projects', token)

    expect(response.status).toBe(200)
    expect(response.body.items.map((project: { key: string }) => project.key)).toEqual(['SAAUTH'])
  })

  it('refuse un cookie de session, même valable, sur toute route /api/v1, quelle que soit la casse du chemin', async () => {
    for (const path of ['/api/v1/projects', '/API/V1/projects', '/api/v1/projects/']) {
      const cookie = await request(context.server())
        .get(path)
        .set('Cookie', world.admin.cookie)
        .set('X-Jalon-CSRF', '1')
        .set('Origin', TEST_APP_ORIGIN)
      expect(cookie.status, path).toBe(401)
      expect(cookie.body, path).toEqual(UNAUTHENTICATED)
    }
    const both = await v1(context, 'get', '/projects', token).set('Cookie', world.admin.cookie)
    expect(both.status).toBe(200)
    expect(both.body.items).toHaveLength(1)
  })

  it('ne lit que le schéma Bearer', async () => {
    for (const header of [
      `Basic ${token}`,
      `bearer ${token}`,
      token,
      `Bearer ${token} extra`,
      'Bearer',
    ]) {
      const response = await request(context.server())
        .get('/api/v1/projects')
        .set('Authorization', header)
      expect(response.status, header).toBe(401)
    }
    expect(
      (await request(context.server()).get(`/api/v1/projects?access_token=${token}`)).status,
    ).toBe(401)
  })

  it('ignore un jeton sur toute route hors /api/v1 : la route répond comme pour un anonyme', async () => {
    const bearer = { Authorization: `Bearer ${token}` }
    for (const path of [
      '/api/auth/me',
      '/api/projects',
      '/api/admin/service-accounts',
      '/api/issues',
    ]) {
      const anonymous = await call(context, 'get', path)
      const withToken = await call(context, 'get', path).set(bearer)
      expect(withToken.status, path).toBe(anonymous.status)
      expect(withToken.body, path).toEqual(anonymous.body)
      expect(withToken.status, path).toBe(401)
    }
    const write = await request(context.server()).post('/api/projects').set(bearer).send({})
    expect(write.status).toBe(403)
    expect((await call(context, 'post', '/api/projects').set(bearer).send({})).status).toBe(401)
  })

  it("n'exempte du CSRF que /api/v1 : une écriture ailleurs sans en-tête reste refusée", async () => {
    const attempt = await request(context.server())
      .post('/api/auth/logout')
      .set('Cookie', world.admin.cookie)
    expect(attempt.status).toBe(403)
    const api = await v1(context, 'post', `/projects/SAAUTH/tickets`, token).send({})
    expect(api.status).toBe(400)
  })

  it('répond la même 401 pour un jeton inconnu, malformé, révoqué, expiré ou de compte désactivé', async () => {
    const unknown = generateApiToken()
    const revokedToken = await issueToken(context, admin.id, accountId)
    await context.app.get(ApiTokenService).revoke({ userId: admin.id }, accountId, revokedToken.id)
    const expiredToken = await issueToken(context, admin.id, accountId)
    await context.prisma.apiToken.update({
      where: { id: expiredToken.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    const lost = await seedServiceAccount(context, admin.id, 'auth-lost')
    const lostToken = await issueToken(context, admin.id, lost)
    await context.app.get(ServiceAccountService).deactivate({ userId: admin.id }, lost)

    const bodies = []
    for (const candidate of [
      unknown,
      `jln_${'a'.repeat(49)}`,
      'jln_court',
      revokedToken.token,
      expiredToken.token,
      lostToken.token,
    ]) {
      const response = await v1(context, 'get', '/projects', candidate)
      expect(response.status).toBe(401)
      bodies.push(response.text)
    }
    expect(new Set(bodies).size).toBe(1)
    expect(JSON.parse(bodies[0] as string)).toEqual(UNAUTHENTICATED)

    await context.app.get(ServiceAccountService).reactivate({ userId: admin.id }, lost)
    expect((await v1(context, 'get', '/projects', lostToken.token)).status).toBe(200)
  })

  it('rejette un jeton mal formé avant toute lecture en base', async () => {
    const spy = vi.spyOn(context.app.get(ApiTokenRepo), 'findByHash')
    const typo = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`
    for (const candidate of [
      typo,
      'jln_',
      `jln_${'a'.repeat(48)}`,
      `xyz_${token.slice(4)}`,
      `${token}x`,
    ]) {
      expect((await v1(context, 'get', '/projects', candidate)).status).toBe(401)
    }
    expect(spy).not.toHaveBeenCalled()
    expect(isApiToken(token)).toBe(true)
    expect(isApiToken(typo)).toBe(false)
    expect((await v1(context, 'get', '/projects', token)).status).toBe(200)
    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })

  it("note la dernière utilisation du jeton au plus une fois par minute, avec l'adresse", async () => {
    const fresh = await issueToken(context, admin.id, accountId)
    expect((await v1(context, 'get', '/projects', fresh.token)).status).toBe(200)
    const first = await context.prisma.apiToken.findUniqueOrThrow({ where: { id: fresh.id } })
    expect(first.lastUsedAt).not.toBeNull()
    expect(first.lastUsedIp).not.toBeNull()
    await v1(context, 'get', '/projects', fresh.token)
    const second = await context.prisma.apiToken.findUniqueOrThrow({ where: { id: fresh.id } })
    expect(second.lastUsedAt?.getTime()).toBe(first.lastUsedAt?.getTime())

    await context.valkey.client.del(`jalon:api-token-use:${fresh.id}`)
    await v1(context, 'get', '/projects', fresh.token)
    const third = await context.prisma.apiToken.findUniqueOrThrow({ where: { id: fresh.id } })
    expect(third.lastUsedAt?.getTime()).toBeGreaterThan(first.lastUsedAt?.getTime() ?? 0)
  })

  it('annonce les limites en en-têtes standard et refuse au-delà avec Retry-After, par jeton', async () => {
    const limited = await issueToken(context, admin.id, accountId)
    const ok = await v1(context, 'get', '/projects', limited.token)
    expect(ok.headers['ratelimit-limit']).toBe('600')
    expect(Number(ok.headers['ratelimit-remaining'])).toBeLessThan(600)
    expect(Number(ok.headers['ratelimit-reset'])).toBeGreaterThan(0)

    await context.valkey.client.set(`jalon:rl:api-token:${sha(limited.id)}`, '600', 'EX', 60)
    const refused = await v1(context, 'get', '/projects', limited.token)
    expect(refused.status).toBe(429)
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0)
    expect(refused.headers['ratelimit-remaining']).toBe('0')
    expect(refused.body).toMatchObject({ error: { status: 429, reason: 'rate_limited' } })
    expect((await v1(context, 'get', '/projects', token)).status).toBe(200)
  })

  it("limite les authentifications refusées par adresse : au-delà, plus rien n'est examiné", async () => {
    const earlier = await context.valkey.client.keys('jalon:rl:api-auth-fail:*')
    if (earlier.length > 0) {
      await context.valkey.client.del(...earlier)
    }
    for (let attempt = 0; attempt < 30; attempt += 1) {
      expect((await v1(context, 'get', '/projects', generateApiToken())).status).toBe(401)
    }
    const blocked = await v1(context, 'get', '/projects', generateApiToken())
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
    expect((await v1(context, 'get', '/projects', token)).status).toBe(429)
    const keys = await context.valkey.client.keys('jalon:rl:api-auth-fail:*')
    await context.valkey.client.del(...keys)
    expect((await v1(context, 'get', '/projects', token)).status).toBe(200)
  })

  it("refuse un jeton dont le compte a perdu ses accords : rien n'est lisible", async () => {
    const empty = await seedServiceAccount(context, admin.id, 'auth-empty')
    const emptyToken = await issueToken(context, admin.id, empty)
    const projects = await v1(context, 'get', '/projects', emptyToken.token)
    expect(projects.body.items).toEqual([])
    expect((await v1(context, 'get', '/projects/SAAUTH', emptyToken.token)).status).toBe(404)
  })

  it("répond un corps d'erreur uniforme sous /api/v1, y compris pour un chemin inconnu", async () => {
    const unknown = await v1(context, 'get', '/inconnu', token)
    expect(unknown.status).toBe(404)
    expect(unknown.body).toEqual({
      error: { status: 404, reason: 'not_found', message: 'The resource was not found.' },
    })
    const missing = await v1(context, 'get', '/projects/NOPE', token)
    expect(missing.body.error).toMatchObject({ status: 404, reason: 'not_found' })
    const invalid = await v1(context, 'get', '/tickets?limit=0', token)
    expect(invalid.body).toEqual({
      error: { status: 400, reason: 'invalid_request', message: 'The request is not valid.' },
    })
    expect((await request(context.server()).get('/api/v1/nowhere')).body.error.status).toBe(404)
  })
})
