import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, rawSessionId, signedIn } from '../support/admin.js'
import { signInWithTotp } from '../support/passkeys.js'
import { flushTestValkey } from '../support/valkey-test.js'

type SessionBody = { ref: string; current: boolean }

describe('sessions du compte connecté', () => {
  let context: AccountsContext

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

  const refsOf = async (session: string): Promise<SessionBody[]> =>
    (await call(context, 'get', '/api/account/sessions', session)).body.sessions

  it('liste ses sessions par référence, la courante repérée, sans identifiant de session', async () => {
    const account = await signedIn(context, 'me@example.test')
    const second = await signInWithTotp(context, account, 1)

    const response = await call(context, 'get', '/api/account/sessions', second)

    expect(response.status).toBe(200)
    expect(response.body.sessions).toHaveLength(2)
    expect(response.body.sessions.filter((session: SessionBody) => session.current)).toHaveLength(1)
    expect(response.text).not.toContain(rawSessionId(account.session))
    expect(response.text).not.toContain(rawSessionId(second))
    expect(response.body.sessions[0]).toMatchObject({ method: 'local', ref: expect.any(String) })
  })

  it('révoque une session par sa référence', async () => {
    const account = await signedIn(context, 'me@example.test')
    const second = await signInWithTotp(context, account, 1)
    const target = (await refsOf(second)).find((session) => !session.current)!

    const response = await call(context, 'delete', `/api/account/sessions/${target.ref}`, second)

    expect(response.status).toBe(204)
    expect((await call(context, 'get', '/api/auth/me', account.session)).status).toBe(401)
    expect((await call(context, 'get', '/api/auth/me', second)).status).toBe(200)
  })

  it("ne touche pas la session d'un autre compte : 404, et une référence mal formée ou un identifiant brut aussi", async () => {
    const mine = await signedIn(context, 'me@example.test')
    const other = await signedIn(context, 'other@example.test')
    const otherRef = (await refsOf(other.session))[0]!.ref

    const foreign = await call(context, 'delete', `/api/account/sessions/${otherRef}`, mine.session)
    const malformed = await call(context, 'delete', '/api/account/sessions/zzz', mine.session)
    const raw = await call(
      context,
      'delete',
      `/api/account/sessions/${rawSessionId(mine.session)}`,
      mine.session,
    )

    expect([foreign.status, malformed.status, raw.status]).toEqual([404, 404, 404])
    expect((await call(context, 'get', '/api/auth/me', other.session)).status).toBe(200)
    expect((await call(context, 'get', '/api/auth/me', mine.session)).status).toBe(200)
  })

  it('révoque toutes les autres sessions et garde la courante', async () => {
    const account = await signedIn(context, 'me@example.test')
    const second = await signInWithTotp(context, account, 1)
    const other = await signedIn(context, 'other@example.test')

    const response = await call(context, 'post', '/api/account/sessions/revoke-others', second)

    expect(response.body).toEqual({ revoked: 1, revokedAssistants: 0 })
    expect((await call(context, 'get', '/api/auth/me', account.session)).status).toBe(401)
    expect((await call(context, 'get', '/api/auth/me', second)).status).toBe(200)
    expect((await call(context, 'get', '/api/auth/me', other.session)).status).toBe(200)
    expect(await refsOf(second)).toHaveLength(1)
  })
})
