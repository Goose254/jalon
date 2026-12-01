import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { captureLogs, cookiePair, seedActiveAccount } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import {
  cleanOidcData,
  closeOidcApp,
  createOidcApp,
  lastOidcAudit,
  oidcIdentity,
  redirectPath,
  signInMethodOf,
  signInWithProvider,
} from '../support/oidc.js'
import type { OidcContext } from '../support/oidc.js'

describe("connexion par le fournisseur : demandes d'accès", () => {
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

  describe("demandes d'accès", () => {
    it('enregistre une demande sans session, une seule par identité, même après un second passage', async () => {
      const unknown = oidcIdentity('4001', 'inconnu@example.test')

      const first = await signInWithProvider(context, { identity: unknown })
      const second = await signInWithProvider(context, { identity: unknown })

      expect([first.session, second.session]).toEqual([null, null])
      expect(redirectPath(first.callback)).toBe('/connexion?sso=demande')
      expect(redirectPath(second.callback)).toBe('/connexion?sso=demande')
      const requests = await context.prisma.accessRequest.findMany({ where: { subject: '4001' } })
      expect(requests).toMatchObject([
        {
          status: 'pending',
          email: 'inconnu@example.test',
          username: 'user4001',
          provider: 'gitlab',
        },
      ])
      expect((await lastOidcAudit(context)).data).toEqual({ repeated: true })
    })

    it('une demande refusée le reste : aucun passage ne la rouvre', async () => {
      const unknown = oidcIdentity('4002', 'refuse@example.test')
      await signInWithProvider(context, { identity: unknown })
      await context.prisma.accessRequest.updateMany({
        where: { subject: '4002' },
        data: { status: 'refused' },
      })

      const again = await signInWithProvider(context, { identity: unknown })

      expect(again.session).toBeNull()
      expect(redirectPath(again.callback)).toBe('/connexion?sso=demande-refusee')
      const requests = await context.prisma.accessRequest.findMany({ where: { subject: '4002' } })
      expect(requests).toMatchObject([{ status: 'refused' }])
      expect((await lastOidcAudit(context)).data).toEqual({ reason: 'access_request_refused' })
    })

    it('approuvée par un administrateur, la demande ouvre la prochaine connexion', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const newcomer = oidcIdentity('4003', 'nouveau@example.test')
      const first = await signInWithProvider(context, { identity: newcomer })
      const pending = await context.prisma.accessRequest.findFirstOrThrow({
        where: { subject: '4003' },
      })

      const approval = await call(
        context,
        'post',
        `/api/admin/access-requests/${pending.id}/approve`,
        admin.session,
      )
      const second = await signInWithProvider(context, { identity: newcomer })

      expect(first.session).toBeNull()
      expect(approval.status).toBe(200)
      expect(redirectPath(second.callback)).toBe('/')
      expect(await signInMethodOf(context, second.session!)).toBe('gitlab')
      expect((await lastOidcAudit(context)).data).toEqual({ via: 'identity' })
    })

    it('une adresse qui coïncide avec un compte local actif ne rattache rien : demande enregistrée, aucune session', async () => {
      const local = await seedActiveAccount(
        { ...context, mail: context.mail } as never,
        'local@example.test',
      )

      const journey = await signInWithProvider(context, {
        identity: oidcIdentity('4004', 'LOCAL@example.test'),
      })

      expect(journey.session).toBeNull()
      expect(redirectPath(journey.callback)).toBe('/connexion?sso=demande')
      expect(await context.prisma.externalIdentity.count({ where: { userId: local.userId } })).toBe(
        0,
      )
      expect(
        await context.prisma.accessRequest.count({
          where: { subject: '4004', status: 'pending' },
        }),
      ).toBe(1)
    })
  })

  it("n'écrit ni jeton, ni code, ni état, ni nonce dans les journaux ni dans l'audit", async () => {
    await context.invitations.create({ email: 'silence@example.test' })
    context.provider.identity = oidcIdentity('5001', 'silence@example.test')
    let started!: request.Response
    let returned = ''
    const logs = await captureLogs(async () => {
      started = await request(context.server()).get('/api/auth/oidc/start')
      returned = context.provider.authorize(String(started.headers['location']))
      await request(context.server())
        .get(`/api/auth/oidc/callback?${returned}`)
        .set('Cookie', cookiePair(started, 'jalon_pending') ?? '')
    })
    const secrets = [
      ...new URL(String(started.headers['location'])).searchParams.values(),
      ...new URLSearchParams(returned).values(),
      'jeton-d-acces-du-faux-fournisseur',
    ].filter((value) => value.length > 8)
    const audit = JSON.stringify(await context.prisma.auditEvent.findMany())

    expect(secrets.length).toBeGreaterThan(3)
    for (const secret of secrets) {
      expect(logs).not.toContain(secret)
      expect(audit).not.toContain(secret)
    }
  })
})
