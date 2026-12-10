import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@notification-preferences.example.test'
const KEY = 'NPR'
const SPACE = 'NPS'
const PATH = '/api/account/notifications'

describe('préférences de notification, appliquées aux notifications et aux courriels', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    context.mail.sent.length = 0
    world = await seedTicketWorld(context, SUFFIX, KEY)
  })

  afterEach(async () => {
    await purgeSpaces(context, [SPACE])
    await purgeTickets(context, SUFFIX, [KEY])
    await flushTestValkey(context.valkey.client)
  })

  const set = (who: Person, body: object) => send(context, who, 'patch', PATH, body)
  const inbox = async (who: Person): Promise<string[]> =>
    (
      (await send(context, who, 'get', '/api/notifications')).body.notifications as {
        kind: string
      }[]
    ).map((row) => row.kind)
  const unread = async (who: Person): Promise<number> =>
    (await send(context, who, 'get', '/api/notifications/unread-count')).body.count as number
  const assign = (who: Person, title = 'Ticket') =>
    createIssue(context, world, world.lead, { title, assigneeId: who.id })
  const watch = (who: Person) => send(context, who, 'post', `${world.base}/issues/1/watchers`, {})

  describe('lecture et écriture', () => {
    it("rend les réglages d'origine : application partout, courriel pour attribution et mentions, pas de résumé", async () => {
      const read = await send(context, world.member, 'get', PATH)

      expect(read.body).toEqual({
        kinds: {
          assigned: { inApp: true, email: true },
          mentioned: { inApp: true, email: true },
          comment: { inApp: true, email: false },
          status_changed: { inApp: true, email: false },
          page_mentioned: { inApp: true, email: true },
          automation: { inApp: true, email: false },
        },
        digest: false,
      })
    })

    it("change un canal à la fois, garde l'autre, et chaque personne ne change que les siennes", async () => {
      const changed = await set(world.member, {
        kinds: { comment: { email: true }, assigned: { inApp: false } },
        digest: true,
      })
      const again = await set(world.member, { kinds: { assigned: { email: false } } })
      const other = await send(context, world.otherMember, 'get', PATH)

      expect(changed.body.kinds.comment).toEqual({ inApp: true, email: true })
      expect(changed.body.kinds.assigned).toEqual({ inApp: false, email: true })
      expect(changed.body.digest).toBe(true)
      expect(again.body.kinds.assigned).toEqual({ inApp: false, email: false })
      expect(other.body.digest).toBe(false)
      expect(other.body.kinds.assigned).toEqual({ inApp: true, email: true })
    })

    it.each([
      ['un corps vide', {}],
      ['un événement inconnu', { kinds: { autre: { email: true } } }],
      ['un canal inconnu', { kinds: { assigned: { sms: true } } }],
      ['un canal non booléen', { kinds: { assigned: { email: 'oui' } } }],
      ['un champ inconnu', { digest: true, ignoreOwn: false }],
      ['des événements vides', { kinds: {} }],
    ])('refuse %s (400)', async (_label, body) => {
      expect((await set(world.member, body)).status).toBe(400)
    })
  })

  describe('application et courriel', () => {
    it("sans notification dans l'application, le courriel part quand même, et inversement", async () => {
      await set(world.member, { kinds: { assigned: { inApp: false } } })
      await set(world.otherMember, { kinds: { assigned: { email: false } } })

      await assign(world.member, 'A')
      await assign(world.otherMember, 'B')

      expect(await inbox(world.member)).toEqual([])
      expect(await unread(world.member)).toBe(0)
      expect(context.mail.sent.map((mail) => mail.to)).toEqual([world.member.email])
      expect(await inbox(world.otherMember)).toEqual(['assigned'])
    })

    it('ne laisse aucune trace en application ni par courriel quand tout est coupé', async () => {
      await set(world.member, { kinds: { assigned: { inApp: false, email: false } } })

      await assign(world.member)

      expect(await inbox(world.member)).toEqual([])
      expect(context.mail.sent).toHaveLength(0)
      expect(
        await context.prisma.notification.count({ where: { recipientId: world.member.id } }),
      ).toBe(0)
    })

    it("un courriel de commentaire ou de statut est optionnel, coupé d'origine, et ne dit rien du commentaire", async () => {
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await watch(world.viewer)
      await watch(world.otherMember)
      await set(world.viewer, {
        kinds: { comment: { email: true }, status_changed: { email: true } },
      })

      await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('secret de comptoir'),
      })
      const available = await send(context, world.lead, 'get', `${world.base}/issues/1/transitions`)
      await send(context, world.lead, 'post', `${world.base}/issues/1/transitions`, {
        transitionId: (available.body.transitions[0] as { id: string }).id,
        version: 1,
      })

      expect(context.mail.sent.map((mail) => [mail.to, mail.subject])).toEqual([
        [world.viewer.email, 'Nouveau commentaire sur NPR-1'],
        [world.viewer.email, 'Changement de statut de NPR-1'],
      ])
      expect(context.mail.sent.every((mail) => !mail.text.includes('secret'))).toBe(true)
      expect(await inbox(world.otherMember)).toEqual(['status_changed', 'comment'])
    })

    it('une mention dans une page respecte les mêmes réglages, application et courriel', async () => {
      const space = await newSpace(context, SPACE, world.admin)
      await joinSpace(context, world.member, 'space-member', space.id)
      await joinSpace(context, world.otherMember, 'space-member', space.id)
      const page = await newPage(context, space.id, 'Page', null, world.admin)
      await set(world.member, { kinds: { page_mentioned: { email: false } } })
      await set(world.otherMember, { kinds: { page_mentioned: { inApp: false } } })

      await send(context, world.admin, 'post', `/api/pages/${page}/comments`, {
        body: mentionDoc(world.member.id, 'M'),
      })
      await send(context, world.admin, 'post', `/api/pages/${page}/comments`, {
        body: mentionDoc(world.otherMember.id, 'O'),
      })

      const listed = async (who: Person): Promise<number> =>
        (
          (await send(context, who, 'get', '/api/page-notifications')).body
            .notifications as unknown[]
        ).length
      expect(await listed(world.member)).toBe(1)
      expect(await listed(world.otherMember)).toBe(0)
      expect(context.mail.sent.map((mail) => mail.to)).toEqual([world.otherMember.email])
    })
  })

  describe("ne jamais élargir ce qu'une personne voit", () => {
    it('tous les réglages à vrai ne notifient pas qui ne lit plus le projet, ni par application ni par courriel', async () => {
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await watch(world.otherMember)
      await set(world.otherMember, {
        kinds: {
          assigned: { inApp: true, email: true },
          comment: { inApp: true, email: true },
          status_changed: { inApp: true, email: true },
          mentioned: { inApp: true, email: true },
        },
        digest: true,
      })
      await context.prisma.roleBinding.deleteMany({ where: { principalId: world.otherMember.id } })
      await context.app.get(AuthzService).bumpVersion()

      await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
        body: textDoc('Bonjour'),
      })

      expect(
        await context.prisma.notification.count({ where: { recipientId: world.otherMember.id } }),
      ).toBe(0)
      expect(context.mail.sent).toHaveLength(0)
    })

    it('un compte de service ne reçoit rien, quels que soient les réglages', async () => {
      const bot = await context.prisma.user.create({
        data: {
          email: `bot${SUFFIX}`,
          displayName: 'Bot',
          kind: 'service_account',
          status: 'active',
        },
      })
      await context.prisma.notificationPreference.create({
        data: { userId: bot.id, kind: 'assigned', inApp: true, email: true },
      })

      const plan = await context.app
        .get((await import('../../src/notifications/notification.service.js')).NotificationService)
        .forAssignment(world.projectId, world.lead.id, bot.id)

      expect(plan.recipients).toEqual([])
    })
  })

  describe('ses propres actions', () => {
    it("ne prévient ni par application ni par courriel l'auteur d'un événement, même quand tout est activé", async () => {
      await set(world.lead, {
        kinds: {
          assigned: { inApp: true, email: true },
          mentioned: { inApp: true, email: true },
          comment: { inApp: true, email: true },
          status_changed: { inApp: true, email: true },
        },
      })
      await createIssue(context, world, world.lead, { title: 'Mien', assigneeId: world.lead.id })
      await watch(world.lead)

      await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
        body: mentionDoc(world.lead.id, 'Moi'),
      })
      const available = await send(context, world.lead, 'get', `${world.base}/issues/1/transitions`)
      await send(context, world.lead, 'post', `${world.base}/issues/1/transitions`, {
        transitionId: (available.body.transitions[0] as { id: string }).id,
        version: 1,
      })

      expect(await inbox(world.lead)).toEqual([])
      expect(context.mail.sent).toHaveLength(0)
    })
  })

  describe('pied des courriels', () => {
    it('chaque courriel de notification porte le lien vers la page des préférences', async () => {
      await assign(world.member)

      expect(context.mail.sent[0]?.text).toMatch(
        /Préférences de notification : https?:\/\/\S+\/compte\/notifications/,
      )
    })
  })
})
