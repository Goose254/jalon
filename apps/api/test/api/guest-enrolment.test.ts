import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import {
  guestAccount,
  purgeGuestWorld,
  seedGuestWorld,
  sharePage,
  shareTicket,
} from '../support/guests.js'
import type { GuestWorld } from '../support/guests.js'
import { send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@guest-enrolment.example.test'
const KEYS = ['GEA']
const SPACES = ['GES']

describe("accès invité : les comptes et leurs rattachements relèvent de l'instance", () => {
  let context: AccountsContext
  let world: GuestWorld
  let instanceAdmin: Person

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeGuestWorld(context, SUFFIX, KEYS, SPACES)
    await flushTestValkey(context.valkey.client)
    context.mail.sent.length = 0
  })

  const seed = async (): Promise<void> => {
    world = await seedGuestWorld(context, SUFFIX, 'GEA', 'GES')
    instanceAdmin = await withInstanceRole(context, `instance${SUFFIX}`, 'instance-admin')
  }
  const project = (): { kind: 'project'; id: string } => ({ kind: 'project', id: world.projectId })

  it("un administrateur de projet ne crée ni ne rattache aucun invité, et n'éprouve aucune adresse", async () => {
    await seed()
    const body = { displayName: 'Squatteur', email: world.member.email }

    expect(
      (await send(context, world.admin, 'post', `${world.base}/guests/invitations`, body)).status,
    ).toBe(404)
    expect((await send(context, world.admin, 'post', '/api/admin/guests', body)).status).toBe(403)
    expect(
      (
        await send(
          context,
          world.admin,
          'post',
          `/api/admin/guests/${world.member.id}/scopes`,
          project(),
        )
      ).status,
    ).toBe(403)
    expect(
      (await send(context, world.admin, 'delete', `${world.base}/guests/${world.member.id}`))
        .status,
    ).toBe(404)
    expect(await context.prisma.user.count({ where: { kind: 'guest' } })).toBe(0)
  })

  it('ne montre à la portée que ses propres invités, sans dernière connexion ni autre portée', async () => {
    await seed()
    const both = await guestAccount(context, world, `both${SUFFIX}`)
    const spaceOnly = await guestAccount(context, world, `space${SUFFIX}`)
    await context.prisma.guestScope.deleteMany({
      where: { guestId: spaceOnly.id, projectId: world.projectId },
    })
    await context.prisma.user.update({ where: { id: both.id }, data: { lastSignInAt: new Date() } })
    await shareTicket(context, world, both)
    await sharePage(context, world, both)

    const view = await send(context, world.admin, 'get', `${world.base}/guests`)

    expect(view.status).toBe(200)
    expect((view.body.guests as { id: string }[]).map((guest) => guest.id)).toEqual([both.id])
    const [listed] = view.body.guests as Record<string, unknown>[]
    expect(Object.keys(listed ?? {}).sort()).toEqual([
      'displayName',
      'email',
      'id',
      'shares',
      'status',
    ])
    expect(
      (listed?.['shares'] as { target: { kind: string } }[]).map((share) => share.target.kind),
    ).toEqual(['ticket'])
  })

  it("l'administration invite avec des portées, rattache, prévient l'invité dans sa langue et détache", async () => {
    await seed()
    const invited = await send(context, instanceAdmin, 'post', '/api/admin/guests', {
      displayName: 'Dominique',
      email: `Dominique${SUFFIX}`,
      scopes: [project()],
    })

    expect(invited.status).toBe(201)
    const account = await context.prisma.user.findUniqueOrThrow({
      where: { email: `dominique${SUFFIX}` },
    })
    expect(account).toMatchObject({ kind: 'guest', status: 'invited' })
    const listed = (invited.body.guests as { id: string; scopes: unknown[] }[]).find(
      (guest) => guest.id === account.id,
    )
    expect(listed?.scopes).toEqual([
      { kind: 'project', id: world.projectId, name: expect.any(String) },
    ])
    expect(invited.body.scopeChoices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'project', id: world.projectId }),
        expect.objectContaining({ kind: 'space', id: world.spaceId }),
      ]),
    )

    const active = await guestAccount(context, world, `actif${SUFFIX}`, { language: 'en' })
    await context.prisma.guestScope.deleteMany({
      where: { guestId: active.id, spaceId: world.spaceId },
    })
    context.mail.sent.length = 0
    const attached = await send(
      context,
      instanceAdmin,
      'post',
      `/api/admin/guests/${active.id}/scopes`,
      {
        kind: 'space',
        id: world.spaceId,
      },
    )

    expect(attached.status).toBe(200)
    const mails = context.mail.sent.filter((mail) => mail.to === active.email)
    expect(mails.map((mail) => mail.subject)).toEqual([
      expect.stringContaining('a new guest access'),
    ])
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'guest.attached', targetId: active.id },
      }),
    ).toBe(1)

    const share = await sharePage(context, world, active)
    const detached = await send(
      context,
      instanceAdmin,
      'delete',
      `/api/admin/guests/${active.id}/scopes/space/${world.spaceId}`,
    )
    expect(detached.status).toBe(200)
    expect(
      (await context.prisma.guestShare.findUniqueOrThrow({ where: { id: share } })).revokedAt,
    ).not.toBeNull()
    expect(
      (
        await send(
          context,
          instanceAdmin,
          'delete',
          `/api/admin/guests/${active.id}/scopes/nope/${world.spaceId}`,
        )
      ).status,
    ).toBe(400)
  })

  it("refuse l'adresse d'une personne d'un seul motif ; supprimer un invité libère son adresse", async () => {
    await seed()
    const refused = await send(context, instanceAdmin, 'post', '/api/admin/guests', {
      displayName: 'Faux invité',
      email: world.member.email.toUpperCase(),
    })
    expect(refused.status).toBe(409)
    expect(refused.body).toEqual({
      statusCode: 409,
      message: 'Cette adresse ne peut pas être invitée.',
      reason: 'guest_email_refused',
    })

    const guest = await guestAccount(context, world, `libre${SUFFIX}`)
    const blocked = await send(context, instanceAdmin, 'post', '/api/admin/invitations', {
      email: guest.email,
    })
    expect(blocked.status).toBe(409)
    expect(
      (await send(context, instanceAdmin, 'delete', `/api/admin/guests/${guest.id}`)).status,
    ).toBe(204)
    const freed = await send(context, instanceAdmin, 'post', '/api/admin/invitations', {
      email: guest.email,
    })
    expect(freed.status).toBe(201)
    expect(
      await context.prisma.user.findUniqueOrThrow({ where: { email: guest.email } }),
    ).toMatchObject({ kind: 'person', status: 'invited' })
  })
})
