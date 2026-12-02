import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { cookiePair } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { clearRateLimits, codeOf, openRequest, purgeOAuth, register } from '../support/oauth.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  oidcIdentity,
  redirectPath,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'

describe('consentement après une connexion par le fournisseur', () => {
  let context: OidcContext

  beforeAll(async () => {
    context = await createOidcApp()
    await clearRateLimits(context)
  })

  afterEach(async () => {
    await purgeOAuth(context)
    await cleanOidcData(context)
  })

  afterAll(async () => {
    await closeOidcApp(context)
  })

  it('le navigateur qui a ouvert la demande la retrouve après le fournisseur, et lui seul', async () => {
    const user = await context.prisma.user.create({
      data: { email: 'sso-consent@example.test', displayName: 'Par GitLab', status: 'active' },
    })
    await context.prisma.externalIdentity.create({
      data: { userId: user.id, provider: 'gitlab', subject: '4242', username: 'parlab' },
    })
    const clientId = await register(context)
    const opened = await openRequest(context, TEST_APP_ORIGIN, clientId)

    // Le même navigateur part chez le fournisseur avec son témoin de demande, et revient.
    context.provider.identity = oidcIdentity('4242', 'sso-consent@example.test')
    const start = await request(context.server())
      .get('/api/auth/oidc/start')
      .set('Cookie', opened.binder)
    const returned = context.provider.authorize(String(start.headers['location']))
    const callback = await request(context.server())
      .get(`/api/auth/oidc/callback?${returned}`)
      .set('Cookie', `${opened.binder}; ${cookiePair(start, 'jalon_pending') ?? ''}`)
    const session = cookiePair(callback, 'jalon_sid') ?? ''

    const elsewhere = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', session)
    const view = await request(context.server())
      .get(`/api/assistants/requests/${opened.id}`)
      .set('Cookie', `${session}; ${opened.binder}`)
    const decided = await call(
      context,
      'post',
      `/api/assistants/requests/${opened.id}/decision`,
      `${session}; ${opened.binder}`,
    ).send({ approve: true, access: 'read' })

    expect(redirectPath(callback)).toBe('/')
    expect(elsewhere.status).toBe(404)
    expect(view.status).toBe(200)
    expect(decided.status).toBe(200)
    expect(codeOf(decided.body.redirect as string)).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})
