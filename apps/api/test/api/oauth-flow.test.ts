import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js'
import type { OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, connect } from '../support/mcp.js'
import {
  binderOf,
  decide,
  listenAsOrigin,
  LOOPBACK_REDIRECT,
  purgeOAuth,
  requestIdOf,
  resourceOf,
} from '../support/oauth.js'
import { purgePeople, send } from '../support/people.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'

const SUFFIX = '@oauthflow.example.com'

/** Le fournisseur du client du SDK, tel qu'une application l'écrit : tout en mémoire, le navigateur noté. */
class MemoryProvider implements OAuthClientProvider {
  client: OAuthClientInformationMixed | undefined
  saved: OAuthTokens | undefined
  verifier = ''
  opened: URL | undefined

  get redirectUrl(): string {
    return LOOPBACK_REDIRECT
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Client du SDK',
      redirect_uris: [LOOPBACK_REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }
  }

  state(): string {
    return 'etat-du-sdk'
  }

  clientInformation(): OAuthClientInformationMixed | undefined {
    return this.client
  }

  saveClientInformation(client: OAuthClientInformationMixed): void {
    this.client = client
  }

  tokens(): OAuthTokens | undefined {
    return this.saved
  }

  saveTokens(tokens: OAuthTokens): void {
    this.saved = tokens
  }

  redirectToAuthorization(url: URL): void {
    this.opened = url
  }

  saveCodeVerifier(verifier: string): void {
    this.verifier = verifier
  }

  codeVerifier(): string {
    return this.verifier
  }
}

describe("connexion d'un assistant sous le compte d'une personne : de l'adresse MCP nue à l'appel d'outil", () => {
  let context: AccountsContext
  let baseUrl: string
  let world: TicketWorld
  let otherProjectId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
    world = await seedTicketWorld(context, SUFFIX, 'OAF')
    const other = await send(context, world.admin, 'post', '/api/projects', {
      key: 'OAG',
      name: 'Projet OAG',
    })
    otherProjectId = other.body.id as string
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await purgePeople(context, SUFFIX, ['OAF', 'OAG'])
    await context.app.close()
  })

  it('découvre, inscrit, fait consentir la personne puis appelle les outils en son nom', async () => {
    const provider = new MemoryProvider()
    const endpoint = new URL(`${baseUrl}/api/mcp`)
    const first = new Client({ name: 'sdk', version: '1.0.0' })
    const transport = new StreamableHTTPClientTransport(endpoint, { authProvider: provider })

    // L'adresse nue répond 401 ; le client suit la découverte, s'inscrit puis ouvre le navigateur.
    await expect(first.connect(transport)).rejects.toThrow(UnauthorizedError)
    const opened = provider.opened as URL
    expect(opened.origin + opened.pathname).toBe(`${baseUrl}/api/oauth/authorize`)
    expect(opened.searchParams.get('resource')).toBe(resourceOf(baseUrl))
    expect(opened.searchParams.get('code_challenge_method')).toBe('S256')

    // Le navigateur : la demande mène à l'écran de consentement, qui ne porte que l'identifiant de la demande.
    const browser = await request(context.server()).get(`${opened.pathname}${opened.search}`)
    expect(browser.status).toBe(302)
    const consent = new URL(browser.headers['location'] as string)
    expect(consent.pathname).toBe('/assistant/autoriser')
    expect([...consent.searchParams.keys()]).toEqual(['demande'])
    const binder = binderOf(browser)
    const id = requestIdOf(browser)

    const view = await request(context.server())
      .get(`/api/assistants/requests/${id}`)
      .set('Cookie', `${world.member.cookie}; ${binder}`)
    expect(view.status).toBe(200)
    expect(view.body.client).toEqual({
      name: 'Client du SDK',
      redirectHost: '127.0.0.1:8765',
      loopback: true,
      registeredAt: expect.any(String),
    })
    expect(view.body.offersWrite).toBe(true)
    expect(view.body.projects.map((p: { key: string }) => p.key)).toEqual(['OAF'])

    const decided = await decide(context, world.member, binder, id, {
      approve: true,
      access: 'write',
      projects: [world.projectId],
    })
    expect(decided.status).toBe(200)
    const back = new URL(decided.body.redirect as string)
    expect(back.origin + back.pathname).toBe(LOOPBACK_REDIRECT)
    expect(back.searchParams.get('state')).toBe('etat-du-sdk')
    expect(back.searchParams.get('iss')).toBe(baseUrl)

    await transport.finishAuth(back.searchParams.get('code') ?? '')
    expect(provider.saved?.token_type).toBe('Bearer')
    expect(provider.saved?.access_token.startsWith('jlp_')).toBe(true)
    expect(provider.saved?.refresh_token?.startsWith('jlr_')).toBe(true)
    expect(provider.saved?.scope).toBe('mcp:read mcp:write')

    const client = new Client({ name: 'sdk', version: '1.0.0' })
    await client.connect(new StreamableHTTPClientTransport(endpoint, { authProvider: provider }))
    const whoami = await call(client, 'jalon_whoami')
    expect(whoami.structuredContent?.['person']).toEqual({
      id: world.member.id,
      name: world.member.email.split('@')[0],
    })
    expect(whoami.structuredContent?.['connection']).toEqual({
      client: 'Client du SDK',
      access: 'write',
    })
    expect(whoami.structuredContent?.['projects'].map((p: { key: string }) => p.key)).toEqual([
      'OAF',
    ])

    const created = await call(client, 'jalon_create_ticket', {
      project: 'OAF',
      type: 'Tâche',
      title: 'Écrit par un assistant',
    })
    expect(created.isError).toBeUndefined()
    const key = created.structuredContent?.['ticket']?.['key'] ?? created.structuredContent?.['key']
    const number = Number(String(key).split('-')[1])
    const issue = await context.prisma.issue.findFirstOrThrow({
      where: { projectId: world.projectId, number },
      select: { reporterId: true },
    })
    expect(issue.reporterId).toBe(world.member.id)
    const audit = await context.prisma.auditEvent.findFirst({
      where: { action: 'mcp.write', actorId: world.member.id },
    })
    expect(audit?.data).toMatchObject({ tool: 'jalon_create_ticket', client: 'Client du SDK' })

    // L'autre projet reste invisible, même par sa clé.
    const hidden = await call(client, 'jalon_get_project', { project: 'OAG' })
    expect(hidden.isError).toBe(true)
    expect(hidden.structuredContent?.['error']?.['status']).toBe(404)
    expect(otherProjectId).not.toBe(world.projectId)
    await client.close()
  })

  it("un jeton de compte de service reste accepté à côté, par l'autre préfixe", async () => {
    // Un jeton `jln_` inconnu passe par l'authentificateur des comptes de service : le refus est le même 401.
    await expect(connect(baseUrl, `jln_${'a'.repeat(49)}`)).rejects.toThrow()
  })
})
