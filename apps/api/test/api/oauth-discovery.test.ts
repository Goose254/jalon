import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { connect, listen, MCP_PATH, rawPost } from '../support/mcp.js'
import { clearRateLimits, purgeOAuth, register, seedConnection } from '../support/oauth.js'
import { person, purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { seedTicketWorld } from '../support/tickets.js'

const SUFFIX = '@oauthdiscovery.example.com'
const PRM = '/.well-known/oauth-protected-resource/api/mcp'
const PRM_ROOT = '/.well-known/oauth-protected-resource'
const ASM = '/.well-known/oauth-authorization-server'
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

/** Toutes les adresses du serveur d'autorisation, avec la méthode que chacune attend. */
const OAUTH_ROUTES: ['get' | 'post', string][] = [
  ['get', PRM],
  ['get', PRM_ROOT],
  ['get', ASM],
  ['post', '/api/oauth/register'],
  ['get', '/api/oauth/authorize'],
  ['post', '/api/oauth/token'],
  ['post', '/api/oauth/revoke'],
]

describe("découverte du serveur d'autorisation", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  beforeEach(async () => {
    await clearRateLimits(context)
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await context.app.close()
  })

  it('le 401 du serveur MCP annonce les métadonnées de la ressource protégée et les portées', async () => {
    const response = await rawPost(context, {}, TOOLS_LIST)

    expect(response.status).toBe(401)
    expect(response.headers['www-authenticate']).toBe(
      `Bearer realm="jalon-mcp", resource_metadata="${TEST_APP_ORIGIN}${PRM}", scope="mcp:read mcp:write"`,
    )
  })

  it('les métadonnées de la ressource ne disent que ce que la RFC 9728 demande, au chemin du serveur et à la racine', async () => {
    for (const path of [PRM, PRM_ROOT]) {
      const response = await request(context.server()).get(path)

      expect(response.status, path).toBe(200)
      expect(response.body, path).toEqual({
        resource: `${TEST_APP_ORIGIN}/api/mcp`,
        authorization_servers: [TEST_APP_ORIGIN],
        scopes_supported: ['mcp:read', 'mcp:write'],
        bearer_methods_supported: ['header'],
      })
    }
  })

  it("les métadonnées du serveur d'autorisation n'offrent que le code avec PKCE S256 et des clients publics", async () => {
    const response = await request(context.server()).get(ASM)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      issuer: TEST_APP_ORIGIN,
      authorization_endpoint: `${TEST_APP_ORIGIN}/api/oauth/authorize`,
      token_endpoint: `${TEST_APP_ORIGIN}/api/oauth/token`,
      registration_endpoint: `${TEST_APP_ORIGIN}/api/oauth/register`,
      revocation_endpoint: `${TEST_APP_ORIGIN}/api/oauth/revoke`,
      scopes_supported: ['mcp:read', 'mcp:write'],
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
    })
  })

  it("n'ouvre rien d'autre sous /.well-known, ni sous /api", async () => {
    const paths = [
      '/.well-known/oauth-protected-resource/api',
      '/.well-known/openid-configuration',
      '/.well-known/oauth-authorization-server/api',
      '/api/.well-known/oauth-authorization-server',
      '/api/oauth/userinfo',
    ]
    for (const path of paths) {
      expect((await request(context.server()).get(path)).status, path).toBe(404)
    }
  })

  it("refuse une origine étrangère sur chaque adresse du serveur d'autorisation", async () => {
    for (const [method, path] of OAUTH_ROUTES) {
      const response = await request(context.server())
        [method](path)
        .set('Origin', 'https://attaquant.example.com')

      expect(response.status, path).toBe(403)
    }
  })

  it('ne dit rien des clients : un client inconnu et un client réel au retour faux mènent à la même adresse', async () => {
    const real = await register(context)
    const unknown = await request(context.server()).get(
      '/api/oauth/authorize?client_id=inconnu&redirect_uri=https%3A%2F%2Fx.example.com',
    )
    const known = await request(context.server()).get(
      `/api/oauth/authorize?client_id=${real}&redirect_uri=https%3A%2F%2Fx.example.com`,
    )

    expect(unknown.status).toBe(302)
    expect(known.status).toBe(302)
    expect(known.headers['location']).toBe(unknown.headers['location'])
    expect(unknown.headers['location']).toBe(
      `${TEST_APP_ORIGIN}/assistant/autoriser?erreur=demande`,
    )
  })
})

describe('MCP_PERSONAL_ENABLED=false', () => {
  let context: AccountsContext
  let serviceToken = ''
  let personalToken = ''

  beforeAll(async () => {
    process.env['MCP_PERSONAL_ENABLED'] = 'false'
    context = await createAccountsApp()
    const world = await seedTicketWorld(context, SUFFIX, 'OAD')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'oauth-off')
    await grantToServiceAccount(context, account, 'project-member', { projectId: world.projectId })
    serviceToken = (await issueToken(context, admin.id, account)).token
    personalToken = (await seedConnection(context, (await person(context, `p${SUFFIX}`)).id)).access
  })

  afterAll(async () => {
    process.env['MCP_PERSONAL_ENABLED'] = 'true'
    await purgeServiceAccounts(context)
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX, ['OAD'])
    await context.app.close()
  })

  it("les documents, l'inscription, l'autorisation et les jetons répondent 404 ; le consentement aussi", async () => {
    for (const [method, path] of OAUTH_ROUTES) {
      expect((await request(context.server())[method](path)).status, path).toBe(404)
    }
    const who = await person(context, `consent${SUFFIX}`)
    const consent = await request(context.server())
      .get(`/api/assistants/requests/${'a'.repeat(43)}`)
      .set('Cookie', who.cookie)
    expect(consent.status).toBe(404)
    expect(consent.body).toEqual({
      statusCode: 404,
      message: 'Introuvable.',
      reason: 'personal_disabled',
    })
    const assistants = await request(context.server())
      .get('/api/account/assistants')
      .set('Cookie', who.cookie)
    expect(assistants.body).toEqual({ enabled: false, connections: [] })
  })

  it("le 401 n'annonce plus de découverte, un jeton de connexion est refusé, un jeton de compte de service passe", async () => {
    const anonymous = await rawPost(context, {}, TOOLS_LIST)
    const personal = await rawPost(
      context,
      { Authorization: `Bearer ${personalToken}` },
      TOOLS_LIST,
    )
    const baseUrl = await listen(context)
    const client = await connect(baseUrl, serviceToken)

    expect(anonymous.headers['www-authenticate']).toBe('Bearer realm="jalon-mcp"')
    expect(personal.status).toBe(401)
    expect((await client.listTools()).tools.length).toBeGreaterThan(0)
    await client.close()
  })
})

describe('sans MCP_PERSONAL_ENABLED : désactivé par défaut', () => {
  let context: AccountsContext

  beforeAll(async () => {
    delete process.env['MCP_PERSONAL_ENABLED']
    context = await createAccountsApp()
  })

  afterAll(async () => {
    process.env['MCP_PERSONAL_ENABLED'] = 'true'
    await context.app.close()
  })

  it("chaque adresse du serveur d'autorisation répond 404 et le 401 n'annonce rien", async () => {
    for (const [method, path] of OAUTH_ROUTES) {
      expect((await request(context.server())[method](path)).status, path).toBe(404)
    }
    const anonymous = await rawPost(context, {}, TOOLS_LIST)

    expect(anonymous.headers['www-authenticate']).toBe('Bearer realm="jalon-mcp"')
  })
})

describe('MCP_ENABLED=false coupe aussi les connexions personnelles', () => {
  let context: AccountsContext

  beforeAll(async () => {
    process.env['MCP_ENABLED'] = 'false'
    context = await createAccountsApp()
  })

  afterAll(async () => {
    delete process.env['MCP_ENABLED']
    await context.app.close()
  })

  it('tout répond 404', async () => {
    for (const [method, path] of [...OAUTH_ROUTES, ['post', MCP_PATH] as const]) {
      expect((await request(context.server())[method](path)).status, path).toBe(404)
    }
  })
})
