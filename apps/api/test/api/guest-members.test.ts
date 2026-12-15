import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearStoredFiles, pngBytes, textDoc, upload } from '../support/content.js'
import { newPage } from '../support/documents.js'
import {
  guestAccount,
  purgeGuestWorld,
  seedGuestWorld,
  sharePage,
  shareTicket,
} from '../support/guests.js'
import type { GuestWorld } from '../support/guests.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@guest-members.example.test'
const KEYS = ['GMA']
const SPACES = ['GMS']

describe('accès invité, côté membres : commentaires, courriels, fichiers', () => {
  let context: AccountsContext
  let world: GuestWorld
  let guest: Person

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
    await clearStoredFiles()
  })

  afterEach(async () => {
    await purgeGuestWorld(context, SUFFIX, KEYS, SPACES)
    await flushTestValkey(context.valkey.client)
    context.mail.sent.length = 0
  })

  const seed = async (language: 'fr' | 'en' = 'fr'): Promise<void> => {
    world = await seedGuestWorld(context, SUFFIX, 'GMA', 'GMS')
    guest = await guestAccount(context, world, `guest${SUFFIX}`, { language })
  }
  const comments = (): string => `${world.issuePath}/comments`
  const mailsTo = (who: Person) => context.mail.sent.filter((mail) => mail.to === who.email)

  it("garde un commentaire interne par défaut ; le rendre visible exige la clé et un partage vivant, et s'audite", async () => {
    await seed()
    const internal = await send(context, world.member, 'post', comments(), {
      body: textDoc('interne'),
    })
    expect(internal.body.guestVisible).toBe(false)
    const visibility = `${comments()}/${internal.body.id}/guest-visibility`

    expect(
      (await send(context, world.admin, 'patch', visibility, { visible: true })).body.reason,
    ).toBe('no_guest_share')
    expect(
      (
        await send(context, world.member, 'post', comments(), {
          body: textDoc('x'),
          guestVisible: true,
        })
      ).status,
    ).toBe(403)
    expect((await send(context, world.member, 'patch', visibility, { visible: true })).status).toBe(
      403,
    )

    await shareTicket(context, world, guest)
    const shown = await send(context, world.admin, 'patch', visibility, { visible: true })

    expect(shown.status).toBe(200)
    expect(shown.body.guestVisible).toBe(true)
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'guest.comment_visibility', targetId: internal.body.id },
      }),
    ).toBe(1)
    const banner = await send(context, world.viewer, 'get', `${world.issuePath}/guest-shares`)
    expect(banner.body).toEqual({ liveCount: 1, canManage: false, shares: [], candidates: [] })
    const managed = await send(context, world.admin, 'get', `${world.issuePath}/guest-shares`)
    expect(managed.body.canManage).toBe(true)
    expect(managed.body.candidates).toEqual([{ id: guest.id, displayName: `Invité guest` }])
  })

  it("garde le commentaire d'un invité visible des invités, sans que l'équipe puisse le masquer", async () => {
    await seed()
    const share = await shareTicket(context, world, guest)
    const posted = await send(context, guest, 'post', `/api/guest/tickets/${share}/comments`, {
      text: 'Merci',
    })
    const visibility = `${comments()}/${posted.body.id}/guest-visibility`

    const hidden = await send(context, world.admin, 'patch', visibility, { visible: false })

    expect(hidden.status).toBe(409)
    expect(hidden.body.reason).toBe('guest_comment_fixed')
  })

  it("remet en interne un commentaire visible dès qu'il est modifié, par son auteur, quel qu'il soit", async () => {
    await seed()
    const share = await shareTicket(context, world, guest)
    const guestComments = async (): Promise<string[]> =>
      (
        (await send(context, guest, 'get', `/api/guest/tickets/${share}/comments`)).body
          .comments as { body: { content: { content?: { text: string }[] }[] } }[]
      ).map((comment) => comment.body.content[0]?.content?.[0]?.text ?? '')
    const shownBy = async (author: Person, text: string): Promise<string> => {
      const posted = await send(context, author, 'post', comments(), { body: textDoc(text) })
      const visibility = `${comments()}/${posted.body.id as string}/guest-visibility`
      await send(context, world.admin, 'patch', visibility, { visible: true })

      return posted.body.id as string
    }
    const byMember = await shownBy(world.member, 'version validée')
    const byAdmin = await shownBy(world.admin, 'réponse du responsable')
    expect(await guestComments()).toEqual(['version validée', 'réponse du responsable'])
    const sentBefore = context.mail.sent.length

    const edited = await send(context, world.member, 'patch', `${comments()}/${byMember}`, {
      body: textDoc('texte réécrit après coup'),
    })
    const editedByKeyHolder = await send(
      context,
      world.admin,
      'patch',
      `${comments()}/${byAdmin}`,
      {
        body: textDoc('réponse corrigée'),
      },
    )

    expect(edited.status).toBe(200)
    expect(edited.body).toMatchObject({ guestVisible: false, guestVisibilityReset: true })
    expect(editedByKeyHolder.body).toMatchObject({
      guestVisible: false,
      guestVisibilityReset: true,
    })
    expect(await guestComments()).toEqual([])
    expect(context.mail.sent.length).toBe(sentBefore)
    for (const id of [byMember, byAdmin]) {
      expect(
        await context.prisma.auditEvent.count({
          where: {
            action: 'guest.comment_visibility',
            targetId: id,
            data: { path: ['cause'], equals: 'edited' },
          },
        }),
      ).toBe(1)
    }
    const history = await context.prisma.issueChange.findMany({
      where: { issueId: world.issueId, field: 'commentGuestVisibility' },
      orderBy: { createdAt: 'asc' },
    })
    expect(history.map((change) => change.after)).toEqual([
      { commentId: byMember, visible: true, cause: 'set' },
      { commentId: byAdmin, visible: true, cause: 'set' },
      { commentId: byMember, visible: false, cause: 'edited' },
      { commentId: byAdmin, visible: false, cause: 'edited' },
    ])
    // Une modification d'un commentaire interne ne dit rien de plus.
    const again = await send(context, world.member, 'patch', `${comments()}/${byMember}`, {
      body: textDoc('encore'),
    })
    expect(again.body.guestVisibilityReset).toBe(false)
  })

  it('refuse un caractère nul dans un commentaire, un titre ou une page : 400, jamais 500', async () => {
    await seed()
    const nul = 'avant\u0000après'

    expect(
      (await send(context, world.member, 'post', comments(), { body: textDoc(nul) })).status,
    ).toBe(400)
    expect(
      (await send(context, world.member, 'patch', world.issuePath, { title: nul, version: 1 }))
        .status,
    ).toBe(400)
    expect(
      (
        await send(context, world.spaceOwner, 'put', `/api/pages/${world.pageId}/content`, {
          content: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: nul }] }],
          },
        })
      ).status,
    ).toBe(400)
  })

  it("écrit aux invités dans leur langue : partage, commentaire rendu visible, changement de statut, rien d'interne", async () => {
    await seed('en')
    await shareTicket(context, world, guest)
    await send(context, world.member, 'post', comments(), {
      body: textDoc('note interne confidentielle'),
    })
    await send(context, world.admin, 'post', comments(), {
      body: textDoc('Réponse pour le client'),
      guestVisible: true,
    })
    const issue = (await send(context, world.member, 'get', world.issuePath)).body
    const offered = (await send(context, world.member, 'get', `${world.issuePath}/transitions`))
      .body.transitions as { id: string }[]
    await send(context, world.member, 'post', `${world.issuePath}/transitions`, {
      transitionId: offered[0]?.id,
      version: issue.version,
    })

    const mails = mailsTo(guest)

    expect(mails.map((mail) => mail.subject)).toEqual([
      expect.stringContaining('an item was shared with you'),
      'New comment on GMA-1',
      'Status change of GMA-1',
    ])
    for (const mail of mails) {
      expect(mail.text).not.toContain('note interne confidentielle')
      expect(mail.text).not.toContain(world.member.email)
      expect(mail.text).not.toContain('/projets/')
      expect(mail.text).not.toContain('Notification preferences')
    }
    expect(mails[0]?.text).toContain('GMA-1 Ticket partagé')
    expect(mails[1]?.text).toContain('Réponse pour le client')
    expect(mails[2]?.text).toContain('GMA-1')
  })

  it("n'écrit plus à l'invité qui a coupé ses courriels", async () => {
    await seed()
    expect(
      (await send(context, guest, 'patch', '/api/guest/me', { emails: false })).body.emails,
    ).toBe(false)

    await shareTicket(context, world, guest)
    await send(context, world.admin, 'post', comments(), {
      body: textDoc('visible'),
      guestVisible: true,
    })

    expect(mailsTo(guest)).toEqual([])
  })

  it("sert à l'invité les seules images que la page partagée montre", async () => {
    await seed()
    const share = await sharePage(context, world, guest)
    const png = (name: string) => ({ content: pngBytes(name), filename: `${name}.png` })
    const attachments = `/api/pages/${world.pageId}/attachments`
    const shown = await upload(context, world.spaceOwner, attachments, png('montree'))
    const unused = await upload(context, world.spaceOwner, attachments, png('cachee'))
    await send(context, world.spaceOwner, 'put', `/api/pages/${world.pageId}/content`, {
      content: {
        type: 'doc',
        content: [
          { type: 'image', attrs: { attachmentId: shown.body.id, alt: 'schéma', width: null } },
        ],
      },
    })
    const file = (id: string) =>
      send(context, guest, 'get', `/api/guest/pages/${share}/files/${id}`)

    const served = await file(shown.body.id)

    expect(served.status).toBe(200)
    expect(served.headers['x-content-type-options']).toBe('nosniff')
    expect(served.headers['content-security-policy']).toBe('sandbox')
    expect(served.headers['content-type']).toBe('image/png')
    expect((await file(unused.body.id)).status).toBe(404)
    const otherPage = await newPage(context, world.spaceId, 'Autre page', null, world.spaceOwner)
    const elsewhere = await upload(
      context,
      world.spaceOwner,
      `/api/pages/${otherPage}/attachments`,
      png('ailleurs'),
    )
    expect((await file(elsewhere.body.id)).status).toBe(404)
    const page = await send(context, guest, 'get', `/api/guest/pages/${share}`)
    expect(page.body.content.content[0]).toMatchObject({
      type: 'image',
      attrs: { attachmentId: shown.body.id },
    })
    expect((await send(context, guest, 'get', `/api/guest/tickets/${share}`)).status).toBe(404)
  })
})
