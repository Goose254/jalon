import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { rawPost } from '../support/mcp.js'
import {
  clearRateLimits,
  connectPerson,
  listenAsOrigin,
  purgeOAuth,
  register,
  resourceOf,
  tokenRequest,
} from '../support/oauth.js'
import type { Tokens } from '../support/oauth.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'

const SUFFIX = '@oauthrevoke.example.com'
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

describe("révocation des assistants connectés : par la personne, par l'administration, par l'état du compte", () => {
  let context: AccountsContext
  let baseUrl: string
  let admin: Person
  let clientId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    baseUrl = await listenAsOrigin(context)
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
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

  let counter = 0
  const someone = async (): Promise<{ who: Person; tokens: Tokens }> => {
    counter += 1
    const who = await person(context, `p${String(counter)}${SUFFIX}`)
    const tokens = await connectPerson(
      context,
      baseUrl,
      who,
      { approve: true, access: 'read' },
      clientId,
    )

    return { who, tokens }
  }

  /** Effet immédiat : le prochain appel MCP est refusé et le rafraîchissement aussi. */
  const expectDead = async (tokens: Tokens): Promise<void> => {
    const mcp = await rawPost(context, { Authorization: `Bearer ${tokens.access}` }, TOOLS_LIST)
    const refresh = await tokenRequest(context, {
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh,
      client_id: clientId,
      resource: resourceOf(baseUrl),
    })

    expect(mcp.status).toBe(401)
    expect(refresh.body).toEqual({ error: 'invalid_grant' })
  }

  const reasonOf = async (who: Person): Promise<unknown> =>
    (
      await context.prisma.auditEvent.findFirst({
        where: { action: 'oauth.connection.revoke', targetId: who.id },
        orderBy: { createdAt: 'desc' },
      })
    )?.data

  it('la personne voit ses assistants et en révoque un, sans mot de passe, avec effet immédiat', async () => {
    const { who, tokens } = await someone()
    const list = await send(context, who, 'get', '/api/account/assistants')

    expect(list.status).toBe(200)
    expect(list.body.connections).toHaveLength(1)
    const [connection] = list.body.connections as { id: string }[]
    expect(list.body.connections[0]).toMatchObject({
      clientName: 'Assistant de test',
      access: 'read',
      limits: null,
      lastUsedAt: null,
    })
    const ok = await rawPost(context, { Authorization: `Bearer ${tokens.access}` }, TOOLS_LIST)
    expect(ok.status).toBe(200)

    const revoked = await send(
      context,
      who,
      'delete',
      `/api/account/assistants/${connection?.id ?? ''}`,
    )
    expect(revoked.status).toBe(204)
    await expectDead(tokens)
    expect((await send(context, who, 'get', '/api/account/assistants')).body.connections).toEqual(
      [],
    )
    expect(await reasonOf(who)).toMatchObject({ reason: 'person', client: 'Assistant de test' })
  })

  it("une connexion d'une autre personne est inconnue : 404, sans effet", async () => {
    const first = await someone()
    const second = await someone()
    const [connection] = (await send(context, first.who, 'get', '/api/account/assistants')).body
      .connections as { id: string }[]
    const attempt = await send(
      context,
      second.who,
      'delete',
      `/api/account/assistants/${connection?.id ?? ''}`,
    )

    expect(attempt.status).toBe(404)
    expect(
      (await rawPost(context, { Authorization: `Bearer ${first.tokens.access}` }, TOOLS_LIST))
        .status,
    ).toBe(200)
  })

  it("l'administration voit les assistants d'un compte et en révoque un", async () => {
    const { who, tokens } = await someone()
    const list = await send(context, admin, 'get', `/api/admin/users/${who.id}/assistants`)
    const [connection] = list.body.connections as { id: string }[]
    const revoked = await send(
      context,
      admin,
      'delete',
      `/api/admin/users/${who.id}/assistants/${connection?.id ?? ''}`,
    )

    expect(list.status).toBe(200)
    expect(revoked.status).toBe(204)
    await expectDead(tokens)
    expect(await reasonOf(who)).toMatchObject({ reason: 'administrator' })
  })

  it('"révoquer les sessions" d\'un compte révoque aussi ses assistants', async () => {
    const { who, tokens } = await someone()
    const response = await send(
      context,
      admin,
      'post',
      `/api/admin/users/${who.id}/sessions/revoke-all`,
    )

    expect(response.status).toBe(200)
    await expectDead(tokens)
    expect(await reasonOf(who)).toMatchObject({ reason: 'sessions_revoked' })
  })

  it("l'assistant d'un administrateur de l'instance ne se révoque qu'avec toutes les clés d'instance", async () => {
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-oauth-helpdesk',
        name: 'Suite assistance',
        scope: 'instance',
        keys: ['instance.users.manage'],
      },
    })
    const helpdesk = await person(context, `helpdesk${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: helpdesk.id }, role.slug)
    const other = await withInstanceRole(context, `root2${SUFFIX}`, 'instance-admin')
    const tokens = await connectPerson(
      context,
      baseUrl,
      other,
      { approve: true, access: 'read' },
      clientId,
    )
    const [connection] = (
      await send(context, helpdesk, 'get', `/api/admin/users/${other.id}/assistants`)
    ).body.connections as { id: string }[]
    const refused = await send(
      context,
      helpdesk,
      'delete',
      `/api/admin/users/${other.id}/assistants/${connection?.id ?? ''}`,
    )

    expect(refused.status).toBe(403)
    expect(
      (await rawPost(context, { Authorization: `Bearer ${tokens.access}` }, TOOLS_LIST)).status,
    ).toBe(200)
  })

  it('désactiver un compte coupe ses assistants à la requête suivante', async () => {
    const { who, tokens } = await someone()
    const response = await send(context, admin, 'post', `/api/admin/users/${who.id}/deactivate`)

    expect(response.status).toBe(200)
    await expectDead(tokens)
    expect(await reasonOf(who)).toMatchObject({ reason: 'deactivated' })
  })

  it("un compte désactivé sans révocation explicite n'ouvre plus rien non plus", async () => {
    const { who, tokens } = await someone()
    await context.prisma.user.update({ where: { id: who.id }, data: { status: 'deactivated' } })

    await expectDead(tokens)
  })

  it("un lien de réinitialisation posé par l'administration révoque les assistants", async () => {
    const { who, tokens } = await someone()
    const response = await send(context, admin, 'post', `/api/admin/users/${who.id}/reset-link`)

    expect(response.status).toBe(200)
    await expectDead(tokens)
    expect(await reasonOf(who)).toMatchObject({ reason: 'reset' })
  })
})
