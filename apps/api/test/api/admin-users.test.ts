import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { UserRepo } from '../../src/identity/user.repo.js'
import { createAccountsApp, seedActiveAccount, tokenOfLink } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, rawSessionId, signedIn } from '../support/admin.js'
import { signInWithTotp } from '../support/passkeys.js'
import { flushTestValkey } from '../support/valkey-test.js'

const NEUTRAL_CONFLICT = { statusCode: 409, message: 'Action impossible dans cet état.' }

describe('administration : comptes', () => {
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

  const statusOf = async (id: string): Promise<string | undefined> =>
    (await context.prisma.user.findUnique({ where: { id } }))?.status

  it('liste les comptes avec leurs méthodes de connexion, le lien ouvert et les effectifs', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await seedActiveAccount(context, 'member@example.test')
    await context.prisma.externalIdentity.create({
      data: { userId: member.userId, provider: 'gitlab', subject: 's-1', username: 'camille' },
    })
    const invited = await context.invitations.create({ email: 'invited@example.test' })

    const all = await call(context, 'get', '/api/admin/users', admin.session)
    const byEmail = Object.fromEntries(
      all.body.users.map((user: { email: string }) => [user.email, user]),
    )
    const groups = await context.prisma.user.groupBy({ by: ['status'], _count: { _all: true } })
    const filtered = await call(context, 'get', '/api/admin/users?status=invited', admin.session)
    const searched = await call(context, 'get', '/api/admin/users?q=MEMBER@', admin.session)

    expect(all.status).toBe(200)
    expect(byEmail['member@example.test']).toMatchObject({
      status: 'active',
      isInstanceAdmin: false,
      signInProviders: ['local', 'gitlab'],
      openLink: null,
    })
    expect(byEmail['admin@example.test']).toMatchObject({
      isInstanceAdmin: true,
      lastSignInAt: expect.any(String),
    })
    expect(byEmail['invited@example.test']).toMatchObject({
      status: 'invited',
      signInProviders: [],
      openLink: { id: invited.id, purpose: 'invite' },
    })
    for (const group of groups) {
      expect(all.body.counts[group.status]).toBe(group._count._all)
    }
    expect(filtered.body.users.map((user: { email: string }) => user.email)).toEqual([
      'invited@example.test',
    ])
    expect(searched.body.users).toHaveLength(1)
    expect((await call(context, 'get', '/api/admin/users?status=x', admin.session)).status).toBe(
      400,
    )
    expect(all.text).not.toMatch(/hash|secret|tokenHash/i)
  })

  it('détaille un compte : facteurs et sessions par référence, sans identifiant de session', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await signedIn(context, 'member@example.test')

    const detail = await call(context, 'get', `/api/admin/users/${member.userId}`, admin.session)

    expect(detail.status).toBe(200)
    expect(detail.body.user).toMatchObject({ id: member.userId, email: member.email })
    expect(detail.body.factors).toEqual({
      passwordSet: true,
      totpEnrolled: true,
      passkeyCount: 0,
      recoveryCodesLeft: 10,
    })
    expect(detail.body.sessions).toHaveLength(1)
    expect(detail.body.sessions[0]).toMatchObject({ ref: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(Object.keys(detail.body.sessions[0]).sort()).toEqual([
      'createdAt',
      'current',
      'ip',
      'lastSeenAt',
      'method',
      'ref',
      'userAgent',
    ])
    expect(detail.text).not.toContain(rawSessionId(member.session))
    expect(detail.text).not.toMatch(/hash|secret/i)
  })

  it('cache les comptes inconnus ou mal formés : 404', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const unknown = '00000000-0000-7000-8000-000000000009'

    for (const id of [unknown, 'pas-un-identifiant']) {
      for (const [method, suffix] of [
        ['get', ''],
        ['post', '/deactivate'],
        ['post', '/reactivate'],
        ['post', '/reset-link'],
        ['post', '/sessions/revoke-all'],
        ['delete', `/sessions/${'a'.repeat(64)}`],
      ] as const) {
        const response = await call(
          context,
          method,
          `/api/admin/users/${id}${suffix}`,
          admin.session,
        )
        expect(response.status, `${method} ${id}${suffix}`).toBe(404)
      }
      const patch = await call(context, 'patch', `/api/admin/users/${id}`, admin.session).send({
        isInstanceAdmin: true,
      })
      expect(patch.status).toBe(404)
    }
  })

  it('désactive, révoque toutes les sessions, et ne les rend pas à la réactivation', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await signedIn(context, 'member@example.test')
    const second = await signInWithTotp(context, member, 1)

    const deactivated = await call(
      context,
      'post',
      `/api/admin/users/${member.userId}/deactivate`,
      admin.session,
    )
    const afterDeactivation = await call(context, 'get', '/api/auth/me', member.session)
    const reactivated = await call(
      context,
      'post',
      `/api/admin/users/${member.userId}/reactivate`,
      admin.session,
    )
    const afterReactivation = [
      await call(context, 'get', '/api/auth/me', member.session),
      await call(context, 'get', '/api/auth/me', second),
    ]
    const again = await call(
      context,
      'post',
      `/api/admin/users/${member.userId}/reactivate`,
      admin.session,
    )

    expect(deactivated.status).toBe(200)
    expect(deactivated.body).toMatchObject({ id: member.userId, status: 'deactivated' })
    expect(afterDeactivation.status).toBe(401)
    expect(reactivated.body.status).toBe('active')
    expect(afterReactivation.map((response) => response.status)).toEqual([401, 401])
    expect(again.status).toBe(409)
    expect(again.body).toEqual(NEUTRAL_CONFLICT)
  })

  it("refuse (409 neutre) qu'un administrateur se désactive ou se rétrograde lui-même", async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    await seedActiveAccount(context, 'other-admin@example.test', { admin: true })

    const deactivate = await call(
      context,
      'post',
      `/api/admin/users/${admin.userId}/deactivate`,
      admin.session,
    )
    const demote = await call(
      context,
      'patch',
      `/api/admin/users/${admin.userId}`,
      admin.session,
    ).send({ isInstanceAdmin: false })

    expect([deactivate.status, demote.status]).toEqual([409, 409])
    expect(deactivate.body).toEqual(NEUTRAL_CONFLICT)
    expect(demote.body).toEqual(NEUTRAL_CONFLICT)
    expect(await statusOf(admin.userId)).toBe('active')
  })

  it('le dernier administrateur actif ne peut être ni désactivé ni rétrogradé (dépôt, sous verrou)', async () => {
    const only = await seedActiveAccount(context, 'only-admin@example.test', { admin: true })
    const users = context.app.get(UserRepo)

    const deactivate = await users.changeAccess(only.userId, { status: 'deactivated' })
    const demote = await users.changeAccess(only.userId, { isInstanceAdmin: false })

    expect([deactivate.kind, demote.kind]).toEqual(['last_admin', 'last_admin'])
    expect(await statusOf(only.userId)).toBe('active')
  })

  it('deux administrateurs qui se désactivent en même temps : un seul reste actif au minimum', async () => {
    const first = await signedIn(context, 'first@example.test', true)
    const second = await signedIn(context, 'second@example.test', true)

    const results = await Promise.all([
      call(context, 'post', `/api/admin/users/${second.userId}/deactivate`, first.session),
      call(context, 'post', `/api/admin/users/${first.userId}/deactivate`, second.session),
    ])
    const activeAdmins = await context.prisma.user.count({
      where: { isInstanceAdmin: true, status: 'active', email: { endsWith: '@example.test' } },
    })

    expect(results.filter((response) => response.status === 200)).toHaveLength(1)
    expect(activeAdmins).toBe(1)
  })

  it("promeut un compte actif, rétrograde un autre administrateur, refuse de promouvoir un compte qui n'est pas actif", async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await seedActiveAccount(context, 'member@example.test')
    const invited = await context.invitations.create({ email: 'invited@example.test' })

    const promote = await call(
      context,
      'patch',
      `/api/admin/users/${member.userId}`,
      admin.session,
    ).send({ isInstanceAdmin: true })
    const demote = await call(
      context,
      'patch',
      `/api/admin/users/${member.userId}`,
      admin.session,
    ).send({ isInstanceAdmin: false })
    const promoteInvited = await call(
      context,
      'patch',
      `/api/admin/users/${invited.userId}`,
      admin.session,
    ).send({ isInstanceAdmin: true })
    const invalid = await call(
      context,
      'patch',
      `/api/admin/users/${member.userId}`,
      admin.session,
    ).send({ isInstanceAdmin: 'oui' })

    expect([promote.body.isInstanceAdmin, demote.body.isInstanceAdmin]).toEqual([true, false])
    expect(promoteInvited.status).toBe(409)
    expect(invalid.status).toBe(400)
  })

  it('pose un lien de réinitialisation pour un compte actif et révoque ses sessions', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await signedIn(context, 'member@example.test')

    const response = await call(
      context,
      'post',
      `/api/admin/users/${member.userId}/reset-link`,
      admin.session,
    )

    expect(response.status).toBe(200)
    expect(Object.keys(response.body).sort()).toEqual(['expiresAt', 'link', 'mailSent'])
    expect(tokenOfLink(response.body.link)).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect((await call(context, 'get', '/api/auth/me', member.session)).status).toBe(401)
    const stored = await context.prisma.invitation.findFirstOrThrow({
      where: { userId: member.userId, purpose: 'reset' },
    })
    expect(stored.invitedById).toBe(admin.userId)
  })

  it('refuse un lien de réinitialisation à un compte désactivé ou invité (409)', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await seedActiveAccount(context, 'member@example.test')
    const invited = await context.invitations.create({ email: 'invited@example.test' })
    await context.prisma.user.update({
      where: { id: member.userId },
      data: { status: 'deactivated' },
    })

    const responses = [
      await call(context, 'post', `/api/admin/users/${member.userId}/reset-link`, admin.session),
      await call(context, 'post', `/api/admin/users/${invited.userId}/reset-link`, admin.session),
    ]

    expect(responses.map((response) => response.status)).toEqual([409, 409])
    expect(responses[0]?.body).toEqual(NEUTRAL_CONFLICT)
    expect(await context.prisma.invitation.count({ where: { purpose: 'reset' } })).toBe(0)
  })

  it('révoque toutes les sessions, ou une seule désignée par sa référence, sans toucher aux autres comptes', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await signedIn(context, 'member@example.test')
    const other = await signedIn(context, 'other@example.test')
    const memberSecond = await signInWithTotp(context, member, 1)
    const refs = (
      await call(context, 'get', `/api/admin/users/${member.userId}`, admin.session)
    ).body.sessions.map((session: { ref: string }) => session.ref) as string[]
    const otherRef = (await call(context, 'get', `/api/admin/users/${other.userId}`, admin.session))
      .body.sessions[0].ref as string

    const foreign = await call(
      context,
      'delete',
      `/api/admin/users/${member.userId}/sessions/${otherRef}`,
      admin.session,
    )
    const raw = await call(
      context,
      'delete',
      `/api/admin/users/${member.userId}/sessions/${rawSessionId(member.session)}`,
      admin.session,
    )
    const one = await call(
      context,
      'delete',
      `/api/admin/users/${member.userId}/sessions/${refs[0]}`,
      admin.session,
    )
    const alive = [
      await call(context, 'get', '/api/auth/me', member.session),
      await call(context, 'get', '/api/auth/me', memberSecond),
    ]
    const all = await call(
      context,
      'post',
      `/api/admin/users/${member.userId}/sessions/revoke-all`,
      admin.session,
    )

    expect(refs).toHaveLength(2)
    expect([foreign.status, raw.status, one.status]).toEqual([404, 404, 204])
    expect(alive.map((response) => response.status).sort()).toEqual([200, 401])
    expect(all.body).toEqual({ revoked: 1 })
    expect((await call(context, 'get', '/api/auth/me', other.session)).status).toBe(200)
  })

  it('journalise chaque changement sans secret', async () => {
    const admin = await signedIn(context, 'admin@example.test', true)
    const member = await seedActiveAccount(context, 'member@example.test')
    await call(context, 'post', `/api/admin/users/${member.userId}/deactivate`, admin.session)
    await call(context, 'post', `/api/admin/users/${member.userId}/reactivate`, admin.session)
    await call(context, 'post', `/api/admin/users/${member.userId}/reset-link`, admin.session)

    const events = await context.prisma.auditEvent.findMany({
      where: { actorId: admin.userId, targetId: member.userId },
    })

    expect(events.map((event) => event.action).sort()).toEqual([
      'user.deactivate',
      'user.reactivate',
    ])
    expect(JSON.stringify(events)).not.toMatch(/https?:\/\//)
  })
})
