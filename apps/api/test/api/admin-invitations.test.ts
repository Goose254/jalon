import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp, seedActiveAccount, tokenOfLink } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import { directAdminGrants } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

const NEUTRAL_CONFLICT = { statusCode: 409, message: 'Action impossible dans cet état.' }
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe("administration : invitations et demandes d'accès", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.accessRequest.deleteMany({
      where: { email: { endsWith: '@example.test', mode: 'insensitive' } },
    })
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  const openLinkOf = async (token: string): Promise<number> =>
    (await request(context.server()).get(`/api/auth/invitations/${token}`)).status

  describe('invitations', () => {
    it('crée une invitation et renvoie le lien une seule fois', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)

      const response = await call(context, 'post', '/api/admin/invitations', admin.session).send({
        email: ' Nouvelle@Example.test ',
        grantsAdmin: true,
      })
      const user = await context.prisma.user.findUniqueOrThrow({
        where: { email: 'nouvelle@example.test' },
      })

      expect(response.status).toBe(201)
      expect(Object.keys(response.body).sort()).toEqual([
        'expiresAt',
        'id',
        'link',
        'mailSent',
        'userId',
      ])
      expect(response.body.userId).toBe(user.id)
      expect(tokenOfLink(response.body.link)).toMatch(/^[A-Za-z0-9_-]{43}$/)
      expect(user.status).toBe('invited')
      const stored = await context.prisma.invitation.findUniqueOrThrow({
        where: { id: response.body.id },
      })
      expect([stored.grantsAdmin, stored.invitedById]).toEqual([true, admin.userId])
      const listed = await call(context, 'get', '/api/admin/users?status=invited', admin.session)
      expect(listed.text).not.toContain(tokenOfLink(response.body.link))
    })

    it("refuse une adresse invalide (400) ou déjà celle d'un compte actif (409)", async () => {
      const admin = await signedIn(context, 'admin@example.test', true)

      const invalid = await call(context, 'post', '/api/admin/invitations', admin.session).send({
        email: 'pas une adresse',
      })
      const existing = await call(context, 'post', '/api/admin/invitations', admin.session).send({
        email: 'admin@example.test',
      })
      const malformed = await call(context, 'post', '/api/admin/invitations', admin.session).send(
        {},
      )

      expect([invalid.status, existing.status, malformed.status]).toEqual([400, 409, 400])
    })

    it("renouvelle : l'ancien lien est révoqué, un nouveau est renvoyé", async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const first = await context.invitations.create({
        email: 'invited@example.test',
        grantsAdmin: true,
      })

      const renewed = await call(
        context,
        'post',
        `/api/admin/invitations/${first.id}/renew`,
        admin.session,
      )

      expect(renewed.status).toBe(200)
      expect(renewed.body.id).not.toBe(first.id)
      expect(renewed.body.userId).toBe(first.userId)
      expect(await openLinkOf(tokenOfLink(first.link))).toBe(404)
      expect(await openLinkOf(tokenOfLink(renewed.body.link))).toBe(200)
      const stored = await context.prisma.invitation.findUniqueOrThrow({
        where: { id: renewed.body.id },
      })
      expect(stored.grantsAdmin).toBe(true)
    })

    it("refuse de renouveler une invitation dont le compte n'est plus invité (409) et cache l'inconnue (404)", async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const issued = await context.invitations.create({ email: 'invited@example.test' })
      await context.prisma.user.update({ where: { id: issued.userId }, data: { status: 'active' } })

      const renewed = await call(
        context,
        'post',
        `/api/admin/invitations/${issued.id}/renew`,
        admin.session,
      )
      const unknown = await call(
        context,
        'post',
        `/api/admin/invitations/${UNKNOWN}/renew`,
        admin.session,
      )
      const malformed = await call(
        context,
        'post',
        '/api/admin/invitations/pas-un-id/renew',
        admin.session,
      )

      expect(renewed.status).toBe(409)
      expect(renewed.body).toEqual(NEUTRAL_CONFLICT)
      expect([unknown.status, malformed.status]).toEqual([404, 404])
    })

    it('révoque une invitation ouverte (204) ; une invitation déjà révoquée ou inconnue est introuvable', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const issued = await context.invitations.create({ email: 'invited@example.test' })

      const revoked = await call(
        context,
        'delete',
        `/api/admin/invitations/${issued.id}`,
        admin.session,
      )
      const again = await call(
        context,
        'delete',
        `/api/admin/invitations/${issued.id}`,
        admin.session,
      )
      const unknown = await call(
        context,
        'delete',
        `/api/admin/invitations/${UNKNOWN}`,
        admin.session,
      )

      expect([revoked.status, again.status, unknown.status]).toEqual([204, 404, 404])
      expect(await openLinkOf(tokenOfLink(issued.link))).toBe(404)
    })
  })

  describe("demandes d'accès", () => {
    const request = (email: string, subject: string, extra: object = {}) =>
      context.prisma.accessRequest.create({
        data: { provider: 'gitlab', subject, email, name: 'Alex Gitlab', ...extra },
      })

    it('liste les demandes, filtrées par statut', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const pending = await request('pending@example.test', 's-1')
      await request('refused@example.test', 's-2', { status: 'refused' })

      const all = await call(context, 'get', '/api/admin/access-requests', admin.session)
      const only = await call(
        context,
        'get',
        '/api/admin/access-requests?status=pending',
        admin.session,
      )
      const invalid = await call(
        context,
        'get',
        '/api/admin/access-requests?status=x',
        admin.session,
      )

      expect(all.body.requests).toHaveLength(2)
      expect(only.body.requests).toEqual([
        {
          id: pending.id,
          provider: 'gitlab',
          email: 'pending@example.test',
          name: 'Alex Gitlab',
          username: null,
          status: 'pending',
          createdAt: expect.any(String),
          decidedAt: null,
          decidedBy: null,
          existingAccount: null,
        },
      ])
      expect(invalid.status).toBe(400)
    })

    it('approuve : crée le compte actif et son identité GitLab, note la décision', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const pending = await request('Alex@Example.test', 's-1', { username: 'alex' })

      const response = await call(
        context,
        'post',
        `/api/admin/access-requests/${pending.id}/approve`,
        admin.session,
      )
      const user = await context.prisma.user.findUniqueOrThrow({
        where: { email: 'alex@example.test' },
        include: { externalIdentities: true, passwordCredential: true },
      })

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({
        status: 'approved',
        decidedBy: { id: admin.userId, displayName: 'Camille Test' },
      })
      expect([
        user.status,
        await directAdminGrants(context.prisma, user.id),
        user.displayName,
      ]).toEqual(['active', 0, 'Alex Gitlab'])
      expect(user.passwordCredential).toBeNull()
      expect(user.externalIdentities).toMatchObject([
        { provider: 'gitlab', subject: 's-1', username: 'alex' },
      ])
    })

    it('refuse une demande sans créer de compte', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const pending = await request('alex@example.test', 's-1')

      const response = await call(
        context,
        'post',
        `/api/admin/access-requests/${pending.id}/refuse`,
        admin.session,
      )

      expect(response.status).toBe(200)
      expect(response.body.status).toBe('refused')
      expect(await context.prisma.user.count({ where: { email: 'alex@example.test' } })).toBe(0)
    })

    it('une demande déjà décidée répond 409, une inconnue ou mal formée 404', async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const decided = await request('alex@example.test', 's-1', { status: 'refused' })

      const responses = [
        await call(
          context,
          'post',
          `/api/admin/access-requests/${decided.id}/approve`,
          admin.session,
        ),
        await call(
          context,
          'post',
          `/api/admin/access-requests/${decided.id}/refuse`,
          admin.session,
        ),
        await call(context, 'post', `/api/admin/access-requests/${UNKNOWN}/approve`, admin.session),
        await call(context, 'post', `/api/admin/access-requests/${UNKNOWN}/refuse`, admin.session),
        await call(context, 'post', '/api/admin/access-requests/nope/approve', admin.session),
      ]

      expect(responses.map((response) => response.status)).toEqual([409, 409, 404, 404, 404])
    })

    it("n'approuve pas une demande dont l'adresse est un compte désactivé : 409, la demande reste en attente", async () => {
      const admin = await signedIn(context, 'admin@example.test', true)
      const taken = await seedActiveAccount(context, 'taken@example.test')
      await context.prisma.user.update({
        where: { id: taken.userId },
        data: { status: 'deactivated' },
      })
      const pending = await request('taken@example.test', 's-1')

      const response = await call(
        context,
        'post',
        `/api/admin/access-requests/${pending.id}/approve`,
        admin.session,
      )
      const stored = await context.prisma.accessRequest.findUniqueOrThrow({
        where: { id: pending.id },
      })

      expect(response.status).toBe(409)
      expect(stored.status).toBe('pending')
      expect(await context.prisma.externalIdentity.count()).toBe(0)
    })
  })
})
