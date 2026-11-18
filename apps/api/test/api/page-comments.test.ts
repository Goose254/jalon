import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import {
  NOT_FOUND,
  joinSpace,
  newPage,
  newSpace,
  purgeSpaces,
  restrict,
  user,
} from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@page-comments.example.test'
const KEY = 'PCM'

describe('commentaires de page', () => {
  let context: AccountsContext
  let owner: Person
  let member: Person
  let other: Person
  let viewer: Person
  let outsider: Person
  let spaceId: string
  let pageId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    owner = await person(context, `owner${SUFFIX}`)
    member = await person(context, `member${SUFFIX}`)
    other = await person(context, `other${SUFFIX}`)
    viewer = await person(context, `viewer${SUFFIX}`)
    outsider = await person(context, `outsider${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
    await joinSpace(context, member, 'space-member', spaceId)
    await joinSpace(context, other, 'space-member', spaceId)
    await joinSpace(context, viewer, 'space-viewer', spaceId)
    pageId = await newPage(context, spaceId, 'Page commentée', null, owner)
  })

  afterAll(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  beforeEach(() => {
    context.mail.sent.length = 0
  })

  const base = (page = pageId): string => `/api/pages/${page}/comments`
  const post = (who: Person, body: object, page = pageId) =>
    send(context, who, 'post', base(page), { body })

  it('crée, liste, modifie et supprime un commentaire ; seul son auteur le modifie', async () => {
    const created = await post(member, textDoc('première remarque'))
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      author: { id: member.id },
      body: textDoc('première remarque'),
      editedAt: null,
      resolved: false,
      resolvedAt: null,
      resolvedBy: null,
    })
    const id = created.body.id as string

    const listed = await send(context, viewer, 'get', base())
    const edited = await send(context, member, 'patch', `${base()}/${id}`, {
      body: textDoc('remarque corrigée'),
    })
    const forbidden = await send(context, other, 'patch', `${base()}/${id}`, {
      body: textDoc('détournée'),
    })

    expect(listed.body.comments.map((comment: { id: string }) => comment.id)).toContain(id)
    expect(edited.body.editedAt).not.toBeNull()
    expect(edited.body.body).toEqual(textDoc('remarque corrigée'))
    expect(forbidden.status).toBe(403)
    expect((await send(context, member, 'delete', `${base()}/${id}`)).status).toBe(204)
    expect((await send(context, member, 'delete', `${base()}/${id}`)).status).toBe(404)
  })

  it('valide le corps avec le validateur des tickets et paginent les commentaires', async () => {
    const page = await newPage(context, spaceId, 'Pagination', null, owner)
    const table = {
      type: 'doc',
      content: [{ type: 'table', content: [{ type: 'tableRow', content: [] }] }],
    }
    const empty = { type: 'doc', content: [{ type: 'paragraph' }] }
    for (const body of [table, empty, { type: 'doc' }]) {
      expect((await post(member, body, page)).status, JSON.stringify(body)).toBe(400)
    }
    for (const text of ['a', 'b', 'c']) {
      await post(member, textDoc(text), page)
    }

    const first = await send(context, viewer, 'get', `${base(page)}?limit=2`)
    const second = await send(
      context,
      viewer,
      'get',
      `${base(page)}?limit=2&cursor=${first.body.nextCursor}`,
    )

    expect(first.body.comments).toHaveLength(2)
    expect(second.body.comments).toHaveLength(1)
    expect(second.body.nextCursor).toBeNull()
    expect((await send(context, viewer, 'get', `${base(page)}?cursor=x`)).status).toBe(400)
  })

  it('un lecteur ne commente pas (403) et un inconnu reçoit le même 404 que pour une page absente', async () => {
    expect((await post(viewer, textDoc('non'))).status).toBe(403)
    const hidden = await post(outsider, textDoc('non'))
    expect(hidden.status).toBe(404)
    expect(hidden.body).toEqual(NOT_FOUND)
  })

  it("résoudre et rouvrir : l'auteur, ou un détenteur de la modération ; les autres reçoivent 403", async () => {
    const id = (await post(member, textDoc('à résoudre'))).body.id as string
    const resolve = (who: Person, action: 'resolve' | 'reopen') =>
      send(context, who, 'post', `${base()}/${id}/${action}`)

    const refused = await resolve(other, 'resolve')
    const own = await resolve(member, 'resolve')
    const reopened = await resolve(owner, 'reopen')
    const moderated = await resolve(owner, 'resolve')

    expect(refused.status).toBe(403)
    expect(own.body).toMatchObject({ resolved: true, resolvedBy: { id: member.id } })
    expect(reopened.body).toMatchObject({ resolved: false, resolvedAt: null, resolvedBy: null })
    expect(moderated.body).toMatchObject({ resolved: true, resolvedBy: { id: owner.id } })
    expect((await resolve(viewer, 'resolve')).status).toBe(403)
  })

  it("la suppression du commentaire d'un autre exige la modération et laisse une trace d'audit", async () => {
    const id = (await post(member, textDoc('à modérer'))).body.id as string

    const refused = await send(context, other, 'delete', `${base()}/${id}`)
    const removed = await send(context, owner, 'delete', `${base()}/${id}`)

    expect(refused.status).toBe(403)
    expect(removed.status).toBe(204)
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'comment.moderate', targetType: 'page_comment', targetId: id },
      }),
    ).toBe(1)
  })

  describe('mentions', () => {
    it("préviennent, dans l'application et par courriel, ceux qui lisent la page, sauf l'auteur", async () => {
      await post(member, mentionDoc(other.id, 'Other'))
      await post(member, mentionDoc(member.id, 'Member'))

      const list = await send(context, other, 'get', '/api/page-notifications')

      expect(list.body.notifications).toHaveLength(1)
      expect(list.body).toMatchObject({
        unreadCount: 1,
        notifications: [
          {
            kind: 'mentioned',
            read: false,
            page: { id: pageId, title: 'Page commentée', spaceKey: KEY },
            actor: { id: member.id },
          },
        ],
      })
      expect(
        (await send(context, member, 'get', '/api/page-notifications')).body.notifications,
      ).toEqual([])
      expect(context.mail.sent).toHaveLength(1)
      expect(context.mail.sent[0]?.to).toBe(`other${SUFFIX}`)
      expect(context.mail.sent[0]?.subject).toContain('Page commentée')
      expect(context.mail.sent[0]?.text).toContain(`/espaces/${KEY}/pages/${pageId}`)
      expect(context.mail.sent[0]?.text).not.toContain('Voir')
    })

    it("la mention de quelqu'un qui ne lit pas la page ne prévient personne et ne change pas la réponse", async () => {
      const page = await newPage(context, spaceId, 'Page restreinte', null, owner)
      await restrict(context, owner, page, 'view', [user(owner), user(member)])
      const before = await context.prisma.pageNotification.count()

      const unseen = await post(member, mentionDoc(outsider.id, 'Outsider'), page)
      const offList = await post(member, mentionDoc(other.id, 'Other'), page)
      const known = await post(member, mentionDoc(owner.id, 'Owner'), page)

      expect([unseen.status, offList.status, known.status]).toEqual([201, 201, 201])
      expect(Object.keys(unseen.body).sort()).toEqual(Object.keys(known.body).sort())
      expect(await context.prisma.pageNotification.count()).toBe(before + 1)
      expect(context.mail.sent.map((mail) => mail.to)).toEqual([`owner${SUFFIX}`])
      expect(
        (await send(context, outsider, 'get', '/api/page-notifications')).body.notifications,
      ).toEqual([])
    })

    it('une modification ne prévient que les mentions nouvelles', async () => {
      const page = await newPage(context, spaceId, 'Modification', null, owner)
      const id = (await post(member, mentionDoc(other.id, 'Other'), page)).body.id as string
      context.mail.sent.length = 0

      await send(context, member, 'patch', `${base(page)}/${id}`, {
        body: mentionDoc(other.id, 'Other'),
      })
      expect(context.mail.sent).toHaveLength(0)
      await send(context, member, 'patch', `${base(page)}/${id}`, {
        body: mentionDoc(owner.id, 'Owner'),
      })

      expect(context.mail.sent.map((mail) => mail.to)).toEqual([`owner${SUFFIX}`])
    })

    it("la notification d'une page qui devient illisible disparaît de la liste et du compte, et se lit et se marque", async () => {
      const page = await newPage(context, spaceId, 'Devenue privée', null, owner)
      await post(member, mentionDoc(other.id, 'Other'), page)
      const mine = async () => (await send(context, other, 'get', '/api/page-notifications')).body
      const visible = (await mine()).notifications.filter(
        (entry: { page: { id: string } }) => entry.page.id === page,
      )
      expect(visible).toHaveLength(1)

      await restrict(context, owner, page, 'view', [user(owner), user(member)])
      const hidden = (await mine()).notifications.filter(
        (entry: { page: { id: string } }) => entry.page.id === page,
      )
      expect(hidden).toEqual([])

      await send(context, owner, 'delete', `/api/pages/${page}/restrictions/view`)
      const id = visible[0].id as string
      expect(
        (await send(context, member, 'post', `/api/page-notifications/${id}/read`)).status,
      ).toBe(404)
      expect(
        (await send(context, other, 'post', `/api/page-notifications/${id}/read`)).status,
      ).toBe(204)
      expect(
        (await mine()).notifications.find((entry: { id: string }) => entry.id === id).read,
      ).toBe(true)
      const all = await send(context, other, 'post', '/api/page-notifications/read-all')
      expect((await mine()).unreadCount).toBe(0)
      expect(all.body.marked).toBeGreaterThanOrEqual(0)
    })
  })

  it("un espace archivé garde la lecture des commentaires et refuse l'écriture", async () => {
    const id = (await post(member, textDoc('avant archivage'))).body.id as string
    await send(context, owner, 'post', `/api/spaces/${spaceId}/archive`)
    try {
      const reads = await send(context, viewer, 'get', base())
      const writes = await Promise.all([
        post(member, textDoc('après')),
        send(context, member, 'patch', `${base()}/${id}`, { body: textDoc('modifié') }),
        send(context, member, 'delete', `${base()}/${id}`),
        send(context, member, 'post', `${base()}/${id}/resolve`),
      ])

      expect(reads.status).toBe(200)
      expect(writes.map((response) => response.status)).toEqual([409, 409, 409, 409])
      expect(writes[0]?.body).toMatchObject({ reason: 'space_archived' })
    } finally {
      await send(context, owner, 'post', `/api/spaces/${spaceId}/restore`)
    }
    expect((await send(context, member, 'delete', `${base()}/${id}`)).status).toBe(204)
  })
})
