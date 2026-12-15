import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { textDoc } from '../support/content.js'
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
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@guest-surface.example.test'
const KEYS = ['GSA']
const SPACES = ['GSS']

/** Un document qui cite un compte, un ticket, une page, un lien interne et un lien externe. */
const referencesDoc = (userId: string, pageId: string): object => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'mention', attrs: { userId, label: 'Camille' } },
        { type: 'text', text: ' voir ' },
        { type: 'issueRef', attrs: { key: 'GSA-42' } },
        { type: 'text', text: ' et ' },
        { type: 'pageRef', attrs: { pageId } },
        {
          type: 'text',
          text: ' interne',
          marks: [{ type: 'link', attrs: { href: `${TEST_APP_ORIGIN}/projets/x/tickets/3` } }],
        },
        {
          type: 'text',
          text: ' externe',
          marks: [{ type: 'link', attrs: { href: 'https://exemple.org/doc' } }],
        },
      ],
    },
  ],
})

describe('surface invitée : ce que lit un invité', () => {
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
    world = await seedGuestWorld(context, SUFFIX, 'GSA', 'GSS')
    guest = await guestAccount(context, world, `guest${SUFFIX}`)
  }
  const read = (who: Person, path: string) => send(context, who, 'get', `/api/guest${path}`)

  it('sert son compte, sa liste et le ticket partagé, champ par champ', async () => {
    await seed()
    await context.prisma.issue.update({
      where: { id: world.issueId },
      data: { assigneeId: world.member.id },
    })
    const label = await context.prisma.label.create({
      data: { projectId: world.projectId, name: 'interne-secret', nameKey: 'interne-secret' },
    })
    await context.prisma.issueLabel.create({ data: { issueId: world.issueId, labelId: label.id } })
    const ticketShare = await shareTicket(context, world, guest)
    const pageShare = await sharePage(context, world, guest)

    const me = await read(guest, '/me')
    const items = await read(guest, '/items')
    const ticket = await read(guest, `/tickets/${ticketShare}`)

    expect(me.status).toBe(200)
    expect(Object.keys(me.body).sort()).toEqual([
      'displayName',
      'email',
      'emails',
      'kind',
      'language',
    ])
    expect(me.body.kind).toBe('guest')
    expect(items.body.items).toHaveLength(2)
    for (const item of items.body.items as object[]) {
      expect(Object.keys(item).sort()).toEqual([
        'key',
        'kind',
        'level',
        'scopeName',
        'shareId',
        'title',
        'updatedAt',
      ])
    }
    expect(items.body.items.map((item: { shareId: string }) => item.shareId).sort()).toEqual(
      [ticketShare, pageShare].sort(),
    )
    expect(ticket.status).toBe(200)
    expect(Object.keys(ticket.body).sort()).toEqual([
      'assigneeName',
      'createdAt',
      'description',
      'dueDate',
      'key',
      'level',
      'priority',
      'projectName',
      'shareId',
      'statusCategory',
      'statusName',
      'title',
      'typeName',
      'updatedAt',
    ])
    expect(ticket.body.assigneeName).toBe('member')
    const raw = JSON.stringify(ticket.body)
    expect(raw).not.toContain(world.member.id)
    expect(raw).not.toContain(world.member.email)
    expect(raw).not.toContain('interne-secret')
    expect(raw).not.toContain(world.projectId)
  })

  it('rend les références et les liens internes en texte, garde les liens externes', async () => {
    await seed()
    await context.prisma.issue.update({
      where: { id: world.issueId },
      data: { description: referencesDoc(world.member.id, world.pageId) },
    })
    const share = await shareTicket(context, world, guest)

    const ticket = await read(guest, `/tickets/${share}`)

    const raw = JSON.stringify(ticket.body.description)
    expect(raw).not.toContain(world.member.id)
    expect(raw).not.toContain(world.pageId)
    expect(raw).not.toContain(TEST_APP_ORIGIN)
    expect(raw).not.toMatch(/mention|issueRef|pageRef|Camille|GSA-42/)
    expect(ticket.body.description.content[0].content).toEqual([
      { type: 'text', text: "un membre de l'équipe" },
      { type: 'text', text: ' voir ' },
      { type: 'text', text: 'un autre ticket' },
      { type: 'text', text: ' et ' },
      { type: 'text', text: 'page interne' },
      { type: 'text', text: ' interne' },
      {
        type: 'text',
        text: ' externe',
        marks: [{ type: 'link', attrs: { href: 'https://exemple.org/doc' } }],
      },
    ])
  })

  it('ne sert que les commentaires des invités et ceux rendus visibles, neutralisés', async () => {
    await seed()
    const share = await shareTicket(context, world, guest)
    const comments = `${world.issuePath}/comments`
    await send(context, world.member, 'post', comments, { body: textDoc('interne seulement') })
    const visible = await send(context, world.admin, 'post', comments, {
      body: referencesDoc(world.member.id, world.pageId),
      guestVisible: true,
    })
    const posted = await send(context, guest, 'post', `/api/guest/tickets/${share}/comments`, {
      text: 'Bonjour <script>alert(1)</script>\n@member',
    })

    const listed = await read(guest, `/tickets/${share}/comments`)

    expect(visible.status).toBe(201)
    expect(visible.body.guestVisible).toBe(true)
    expect(posted.status).toBe(201)
    expect(listed.body.comments).toHaveLength(2)
    for (const comment of listed.body.comments as object[]) {
      expect(Object.keys(comment).sort()).toEqual([
        'authorName',
        'body',
        'createdAt',
        'from',
        'id',
        'own',
      ])
    }
    const [team, mine] = listed.body.comments as { from: string; own: boolean; body: unknown }[]
    expect(team).toMatchObject({ from: 'team', own: false })
    expect(JSON.stringify(team?.body)).not.toContain(world.member.id)
    expect(mine).toMatchObject({ from: 'guest', own: true })
    expect(mine?.body).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Bonjour <script>alert(1)</script>' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: '@member' }] },
      ],
    })
    expect(JSON.stringify(listed.body)).not.toContain('interne seulement')
    const forMembers = await send(context, world.viewer, 'get', comments)
    const byGuest = (
      forMembers.body.comments as { byGuest: boolean; author: { kind: string } }[]
    ).find((comment) => comment.byGuest)
    expect(byGuest?.author.kind).toBe('guest')
    expect(
      await context.prisma.issueWatcher.count({
        where: { issueId: world.issueId, userId: guest.id },
      }),
    ).toBe(0)
  })

  it("ne montre jamais à un invité les commentaires d'un autre invité du même ticket", async () => {
    await seed()
    const other = await guestAccount(context, world, `second${SUFFIX}`)
    const mine = await shareTicket(context, world, guest)
    const theirs = await shareTicket(context, world, other)
    const post = (who: Person, share: string, text: string) =>
      send(context, who, 'post', `/api/guest/tickets/${share}/comments`, { text })
    await post(guest, mine, 'question du premier')
    await post(other, theirs, 'question du second')
    await send(context, world.admin, 'post', `${world.issuePath}/comments`, {
      body: textDoc('réponse à tous'),
      guestVisible: true,
    })
    const texts = async (who: Person, share: string): Promise<string[]> =>
      (
        (await read(who, `/tickets/${share}/comments`)).body.comments as {
          body: { content: { content?: { text: string }[] }[] }
        }[]
      ).map((comment) => comment.body.content[0]?.content?.[0]?.text ?? '')

    expect(await texts(guest, mine)).toEqual(['question du premier', 'réponse à tous'])
    expect(await texts(other, theirs)).toEqual(['question du second', 'réponse à tous'])
    const forMembers = await send(context, world.viewer, 'get', `${world.issuePath}/comments`)
    expect(forMembers.body.comments).toHaveLength(3)
  })

  it('refuse le commentaire en lecture seule, un corps hors règle, et un débit excessif', async () => {
    await seed()
    const readOnly = await shareTicket(context, world, guest, { level: 'read' })
    const path = `/api/guest/tickets/${readOnly}/comments`

    expect((await send(context, guest, 'post', path, { text: 'non' })).status).toBe(404)
    await shareTicket(context, world, guest, { level: 'comment' })
    expect((await send(context, guest, 'post', path, { text: ' ' })).status).toBe(400)
    expect((await send(context, guest, 'post', path, { text: 'x'.repeat(5001) })).status).toBe(400)
    expect((await send(context, guest, 'post', path, { text: 'a', body: {} })).status).toBe(400)
    expect((await send(context, guest, 'post', path, { text: 'nul\u0000' })).status).toBe(400)
    expect((await send(context, guest, 'post', path, { text: 'cloche\u0007' })).status).toBe(400)
    expect((await send(context, guest, 'post', path, { text: 'a\tb\r\nc' })).status).toBe(201)
    for (let index = 1; index < 30; index += 1) {
      expect((await send(context, guest, 'post', path, { text: `n${index}` })).status).toBe(201)
    }
    expect((await send(context, guest, 'post', path, { text: 'de trop' })).status).toBe(429)
  })

  it("répond 404 au partage d'un autre invité, inconnu ou révoqué, et refuse les membres", async () => {
    await seed()
    const other = await guestAccount(context, world, `other${SUFFIX}`)
    const share = await shareTicket(context, world, other)

    expect((await read(guest, `/tickets/${share}`)).status).toBe(404)
    expect((await read(guest, `/tickets/${share}/comments`)).status).toBe(404)
    expect((await read(guest, '/tickets/00000000-0000-7000-8000-000000000009')).status).toBe(404)
    expect((await read(guest, '/tickets/pas-un-id')).status).toBe(404)
    expect((await read(world.admin, `/tickets/${share}`)).status).toBe(403)
    expect((await read(world.admin, '/me')).status).toBe(403)
    expect(
      (await send(context, world.admin, 'delete', `${world.issuePath}/guest-shares/${share}`))
        .status,
    ).toBe(200)
    expect((await read(other, `/tickets/${share}`)).status).toBe(404)
    expect((await read(other, '/items')).body.items).toEqual([])
  })
})
