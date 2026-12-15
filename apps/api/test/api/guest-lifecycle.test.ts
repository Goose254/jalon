import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { restrict, user } from '../support/documents.js'
import {
  guestAccount,
  purgeGuestWorld,
  seedGuestWorld,
  setInstanceGuests,
  sharePage,
  shareTicket,
} from '../support/guests.js'
import type { GuestWorld } from '../support/guests.js'
import { send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@guest-lifecycle.example.test'
const KEYS = ['GLA', 'GLB']
const SPACES = ['GLS']

describe("surface invitée : ce qui rend un partage inerte ou l'éteint", () => {
  let context: AccountsContext
  let world: GuestWorld
  let guest: Person

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeGuestWorld(context, SUFFIX, KEYS, SPACES)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedGuestWorld(context, SUFFIX, 'GLA', 'GLS')
    guest = await guestAccount(context, world, `guest${SUFFIX}`)
  }
  const ticketOf = (share: string) => send(context, guest, 'get', `/api/guest/tickets/${share}`)
  const pageOf = (share: string) => send(context, guest, 'get', `/api/guest/pages/${share}`)
  const audited = (action: string, targetId: string) =>
    context.prisma.auditEvent.count({ where: { action, targetId } })

  it("cache un partage échu, et n'audite l'échéance qu'à la première lecture", async () => {
    await seed()
    const share = await shareTicket(context, world, guest, {
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    })
    expect((await ticketOf(share)).status).toBe(200)

    await context.prisma.guestShare.update({
      where: { id: share },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })

    expect((await ticketOf(share)).status).toBe(404)
    expect((await send(context, guest, 'get', '/api/guest/items')).body.items).toEqual([])
    expect(await audited('guest.share_expired', share)).toBe(1)
  })

  it('refuse une échéance passée ou trop lointaine', async () => {
    await seed()
    const path = `${world.issuePath}/guest-shares`
    for (const expiresAt of [
      new Date(Date.now() - 1000).toISOString(),
      new Date(Date.now() + 400 * 86_400_000).toISOString(),
    ]) {
      const response = await send(context, world.admin, 'post', path, {
        guestId: guest.id,
        level: 'read',
        expiresAt,
      })
      expect(response.status).toBe(400)
    }
  })

  it('cache le ticket archivé, supprimé, ou déplacé (dont le partage est révoqué)', async () => {
    await seed()
    const share = await shareTicket(context, world, guest)
    await context.prisma.issue.update({
      where: { id: world.issueId },
      data: { archivedAt: new Date() },
    })
    expect((await ticketOf(share)).status).toBe(404)
    await context.prisma.issue.update({ where: { id: world.issueId }, data: { archivedAt: null } })
    expect((await ticketOf(share)).status).toBe(200)

    const target = await send(context, world.admin, 'post', '/api/projects', {
      key: 'GLB',
      name: 'B',
    })
    const version = (await send(context, world.admin, 'get', world.issuePath)).body
      .version as number
    const moved = await send(context, world.admin, 'post', `${world.issuePath}/move`, {
      targetProjectId: target.body.id,
      version,
    })

    expect(moved.status).toBe(200)
    expect((await ticketOf(share)).status).toBe(404)
    expect(
      (await context.prisma.guestShare.findUniqueOrThrow({ where: { id: share } })).revokedAt,
    ).not.toBeNull()

    await context.prisma.issue.delete({ where: { id: world.issueId } })
    expect(await context.prisma.guestShare.count({ where: { id: share } })).toBe(0)
  })

  it("éteint tout quand l'interrupteur du projet ou de l'instance est coupé", async () => {
    await seed()
    const share = await shareTicket(context, world, guest)
    const settings = `${world.base}/guests/settings`

    expect((await send(context, world.admin, 'put', settings, { enabled: false })).status).toBe(200)
    expect((await ticketOf(share)).status).toBe(404)
    expect(
      (await send(context, world.admin, 'get', `${world.issuePath}/guest-shares`)).body.liveCount,
    ).toBe(0)
    expect((await send(context, world.admin, 'put', settings, { enabled: true })).status).toBe(200)
    expect((await ticketOf(share)).status).toBe(200)

    await setInstanceGuests(context, false)
    expect((await ticketOf(share)).status).toBe(401)
    expect((await send(context, guest, 'get', '/api/guest/me')).status).toBe(401)
    expect((await send(context, world.admin, 'put', settings, { enabled: true })).status).toBe(409)
    const instanceAdmin = await withInstanceRole(context, `switch${SUFFIX}`, 'instance-admin')
    const invited = await send(context, instanceAdmin, 'post', '/api/admin/guests', {
      displayName: 'Nouvel invité',
      email: `new${SUFFIX}`,
    })
    expect(invited.status).toBe(409)
    expect(invited.body.reason).toBe('guests_disabled')
  })

  it('désactiver un invité ferme ses sessions sur le champ ; le supprimer garde ses commentaires', async () => {
    await seed()
    const admin = await withInstanceRole(context, `instance${SUFFIX}`, 'instance-admin')
    const share = await shareTicket(context, world, guest)
    await send(context, guest, 'post', `/api/guest/tickets/${share}/comments`, { text: 'Je reste' })

    const deactivated = await send(
      context,
      admin,
      'post',
      `/api/admin/guests/${guest.id}/deactivate`,
    )

    expect(deactivated.status).toBe(200)
    expect((await ticketOf(share)).status).toBe(401)
    expect(await audited('guest.deactivated', guest.id)).toBe(1)
    expect((await send(context, admin, 'delete', `/api/admin/guests/${guest.id}`)).status).toBe(204)
    const kept = await context.prisma.issueComment.findMany({ where: { issueId: world.issueId } })
    expect(kept).toHaveLength(1)
    expect(kept[0]).toMatchObject({ authorId: null, byGuest: true, guestVisible: true })
    expect(await context.prisma.guestShare.count({ where: { id: share } })).toBe(0)
    // Une personne ne passe jamais par ces routes.
    expect(
      (await send(context, admin, 'post', `/api/admin/guests/${world.member.id}/deactivate`))
        .status,
    ).toBe(404)
  })

  it('sert la page partagée et la retire quand une restriction de lecture la couvre', async () => {
    await seed()
    const share = await sharePage(context, world, guest)

    const page = await pageOf(share)
    expect(page.status).toBe(200)
    expect(Object.keys(page.body).sort()).toEqual([
      'content',
      'shareId',
      'spaceName',
      'title',
      'updatedAt',
    ])

    const restricted = await restrict(context, world.spaceOwner, world.pageId, 'view', [
      user(world.spaceOwner),
    ])
    expect(restricted.status).toBe(200)
    expect((await pageOf(share)).status).toBe(404)
    expect(await audited('guest.share_revoked', share)).toBe(1)
    const again = await send(
      context,
      world.spaceOwner,
      'post',
      `/api/pages/${world.pageId}/guest-shares`,
      {
        guestId: guest.id,
        level: 'read',
      },
    )
    expect(again.status).toBe(409)
    expect(again.body.reason).toBe('page_restricted')
  })

  it('refuse de partager avec une personne, un invité inconnu de la portée ou une page en commentaire', async () => {
    await seed()
    const stranger = await context.prisma.user.create({
      data: { email: `stranger${SUFFIX}`, displayName: 'Inconnu', kind: 'guest', status: 'active' },
    })
    const path = `${world.issuePath}/guest-shares`
    const to = (guestId: string) =>
      send(context, world.admin, 'post', path, { guestId, level: 'read' })

    expect((await to(world.member.id)).body.reason).toBe('guest_unknown')
    expect((await to(stranger.id)).body.reason).toBe('guest_unknown')
    expect(
      (
        await send(context, world.spaceOwner, 'post', `/api/pages/${world.pageId}/guest-shares`, {
          guestId: guest.id,
          level: 'comment',
        })
      ).body.reason,
    ).toBe('page_not_shareable')
    expect(
      (await send(context, world.member, 'post', path, { guestId: guest.id, level: 'read' }))
        .status,
    ).toBe(403)
  })
})
