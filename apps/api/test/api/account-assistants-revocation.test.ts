import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp, PASSWORD, totpCode } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import { rawPost } from '../support/mcp.js'
import { purgeOAuth, seedConnection } from '../support/oauth.js'
import { accountRequest, addPasskey } from '../support/passkeys.js'
import { SoftwareAuthenticator } from '../support/software-authenticator.js'
import { flushTestValkey } from '../support/valkey-test.js'

const EMAIL = 'assistants@example.test'
const NEW_PASSWORD = 'un tout nouveau mot de passe 91?'
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

describe('les gestes de sécurité de la personne déconnectent ses assistants', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await purgeOAuth(context)
    await context.app.close()
  })

  afterEach(async () => {
    await purgeOAuth(context)
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  const mcpStatus = async (access: string): Promise<number> =>
    (await rawPost(context, { Authorization: `Bearer ${access}` }, TOOLS_LIST)).status

  /** Vérifie que la connexion est révoquée pour ce motif, journalisé avec la personne pour auteur. */
  const expectRevoked = async (
    userId: string,
    connection: { id: string; access: string },
    reason: string,
  ): Promise<void> => {
    const row = await context.prisma.oAuthConnection.findUniqueOrThrow({
      where: { id: connection.id },
    })
    const audit = await context.prisma.auditEvent.findFirst({
      where: { action: 'oauth.connection.revoke', targetId: userId },
    })

    expect(await mcpStatus(connection.access)).toBe(401)
    expect(row.revokeReason).toBe(reason)
    expect(audit?.actorId).toBe(userId)
    expect(audit?.data).toMatchObject({ connectionId: connection.id, reason })
  }

  it('changer le mot de passe : le prochain appel MCP répond 401', async () => {
    const account = await signedIn(context, EMAIL)
    const connection = await seedConnection(context, account.userId)
    expect(await mcpStatus(connection.access)).toBe(200)

    const response = await call(context, 'post', '/api/account/password', account.session).send({
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    })

    expect(response.status).toBe(204)
    await expectRevoked(account.userId, connection, 'password_changed')
  })

  it('fermer les autres sessions', async () => {
    const account = await signedIn(context, EMAIL)
    const connection = await seedConnection(context, account.userId)

    const response = await call(
      context,
      'post',
      '/api/account/sessions/revoke-others',
      account.session,
    )

    expect(response.body).toEqual({ revoked: 0, revokedAssistants: 1 })
    await expectRevoked(account.userId, connection, 'other_sessions_revoked')
  })

  it("remplacer l'authentificateur", async () => {
    const account = await signedIn(context, EMAIL)
    const connection = await seedConnection(context, account.userId)
    const start = await call(context, 'post', '/api/account/totp/start', account.session).send({
      currentPassword: PASSWORD,
    })

    const confirm = await call(context, 'post', '/api/account/totp/confirm', account.session).send({
      currentPassword: PASSWORD,
      code: totpCode(start.body.secret as string, 1),
    })

    expect(confirm.status).toBe(204)
    await expectRevoked(account.userId, connection, 'totp_replaced')
  })

  it("retirer l'authentificateur, et retirer une clé d'accès", async () => {
    const account = await signedIn(context, EMAIL)
    const authenticator = new SoftwareAuthenticator()
    const first = await addPasskey(context, account.session, authenticator)
    await addPasskey(context, account.session, new SoftwareAuthenticator())
    const before = await seedConnection(context, account.userId)

    const totp = await call(context, 'delete', '/api/account/totp', account.session).send({
      currentPassword: PASSWORD,
    })
    await expectRevoked(account.userId, before, 'totp_removed')
    const after = await seedConnection(context, account.userId)
    const passkey = await accountRequest(
      context,
      'delete',
      `/api/account/passkeys/${first.body.id as string}`,
      account.session,
    )

    expect([totp.status, passkey.status]).toEqual([204, 204])
    const row = await context.prisma.oAuthConnection.findUniqueOrThrow({ where: { id: after.id } })
    expect(row.revokeReason).toBe('passkey_removed')
    expect(await mcpStatus(after.access)).toBe(401)
  })

  it('régénérer les codes de secours ne touche pas aux assistants', async () => {
    const account = await signedIn(context, EMAIL)
    const connection = await seedConnection(context, account.userId)

    const response = await call(
      context,
      'post',
      '/api/account/recovery-codes/regenerate',
      account.session,
    ).send({ currentPassword: PASSWORD })

    expect(response.status).toBe(200)
    expect(await mcpStatus(connection.access)).toBe(200)
  })

  it('un mot de passe actuel faux ne révoque rien', async () => {
    const account = await signedIn(context, EMAIL)
    const connection = await seedConnection(context, account.userId)

    const response = await call(context, 'post', '/api/account/password', account.session).send({
      currentPassword: 'pas le bon mot de passe 12!',
      newPassword: NEW_PASSWORD,
    })

    expect(response.status).toBe(403)
    expect(await mcpStatus(connection.access)).toBe(200)
  })
})
