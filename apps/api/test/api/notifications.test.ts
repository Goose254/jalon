import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { NotificationService } from '../../src/notifications/notification.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc, textDoc } from '../support/content.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@notifications.example.test'
const KEYS = ['NTA']

type Notification = {
  id: string
  kind: string
  issue: { key: string; title: string; projectId: string; number: number }
  actor: { id: string; displayName: string } | null
  createdAt: string
  read: boolean
}

describe('notifications : création, lecture et courriels', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(() => {
    context.mail.sent.length = 0
    context.mail.failing = false
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'NTA')
  }
  const inbox = async (who: Person, query = ''): Promise<Notification[]> =>
    (await send(context, who, 'get', `/api/notifications${query}`)).body
      .notifications as Notification[]
  const kinds = async (who: Person): Promise<string[]> => (await inbox(who)).map((row) => row.kind)
  const count = async (who: Person): Promise<number> =>
    (await send(context, who, 'get', '/api/notifications/unread-count')).body.count as number
  const comment = (who: Person, body: object, number = 1) =>
    send(context, who, 'post', `${world.base}/issues/${number}/comments`, { body })
  const loseAccess = async (userId: string): Promise<void> => {
    await context.prisma.roleBinding.deleteMany({ where: { principalId: userId } })
    await context.app.get(AuthzService).bumpVersion()
  }

  describe('événements', () => {
    it("prévient la personne à qui un ticket est attribué, à la création comme à la modification, jamais l'auteur", async () => {
      await seed()
      await createIssue(context, world, world.lead, {
        title: 'À la création',
        assigneeId: world.member.id,
      })
      await createIssue(context, world, world.lead, {
        title: 'Pour moi',
        assigneeId: world.lead.id,
      })
      await createIssue(context, world, world.lead, { title: 'Plus tard' })
      await send(context, world.lead, 'patch', `${world.base}/issues/3`, {
        version: 1,
        assigneeId: world.member.id,
      })

      const rows = await inbox(world.member)

      expect(rows.map((row) => [row.kind, row.issue.key, row.actor?.id])).toEqual([
        ['assigned', 'NTA-3', world.lead.id],
        ['assigned', 'NTA-1', world.lead.id],
      ])
      expect(await kinds(world.lead)).toEqual([])
    })

    it('prévient une personne mentionnée, et ceux qui observent le ticket, une seule fois chacun', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await send(context, world.otherMember, 'post', `${world.base}/issues/1/watchers`, {})
      await send(context, world.viewer, 'post', `${world.base}/issues/1/watchers`, {})

      await comment(world.lead, mentionDoc(world.otherMember.id, 'Autre'))

      expect(await kinds(world.otherMember)).toEqual(['mentioned'])
      expect(await kinds(world.viewer)).toEqual(['comment'])
      expect(await kinds(world.member)).toEqual(['comment'])
      expect(await kinds(world.lead)).toEqual([])
      expect(await context.prisma.notification.count()).toBe(3)
    })

    it("ne prévient pas l'auteur qui se mentionne et prévient les nouvelles mentions d'un commentaire modifié", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      const posted = await comment(world.lead, mentionDoc(world.lead.id, 'Moi'))
      await send(
        context,
        world.lead,
        'patch',
        `${world.base}/issues/1/comments/${posted.body.id}`,
        {
          body: mentionDoc(world.otherMember.id, 'Autre'),
        },
      )
      await send(
        context,
        world.lead,
        'patch',
        `${world.base}/issues/1/comments/${posted.body.id}`,
        {
          body: mentionDoc(world.otherMember.id, 'Autre'),
        },
      )

      expect(await kinds(world.lead)).toEqual([])
      expect(await kinds(world.otherMember)).toEqual(['mentioned'])
    })

    it("prévient les observateurs d'un changement de statut, pas celui qui le fait", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await send(context, world.viewer, 'post', `${world.base}/issues/1/watchers`, {})
      const available = await send(context, world.lead, 'get', `${world.base}/issues/1/transitions`)
      const move = available.body.transitions[0] as { id: string }

      const done = await send(context, world.lead, 'post', `${world.base}/issues/1/transitions`, {
        transitionId: move.id,
        version: 1,
      })
      await send(
        context,
        world.member,
        'delete',
        `${world.base}/issues/1/watchers/${world.member.id}`,
      )

      expect(done.status).toBe(200)
      expect(await kinds(world.viewer)).toEqual(['status_changed'])
      expect(await kinds(world.member)).toEqual(['status_changed'])
      expect(await kinds(world.lead)).toEqual([])
    })

    it("n'écrit rien quand l'écriture est refusée, et rien pour qui ne lit plus le projet", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await send(context, world.otherMember, 'post', `${world.base}/issues/1/watchers`, {})

      const stale = await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
        version: 7,
        assigneeId: world.otherMember.id,
      })
      expect(stale.status).toBe(409)
      expect(await context.prisma.notification.count()).toBe(0)

      await loseAccess(world.otherMember.id)
      await comment(world.lead, textDoc('Bonjour'))
      await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
        body: mentionDoc(world.otherMember.id, 'Parti'),
      })

      expect(
        await context.prisma.notification.count({ where: { recipientId: world.otherMember.id } }),
      ).toBe(0)
    })
  })

  describe('routes', () => {
    const fill = async (): Promise<void> => {
      await seed()
      await createIssue(context, world, world.lead, { title: 'Un', assigneeId: world.member.id })
      await createIssue(context, world, world.lead, { title: 'Deux', assigneeId: world.member.id })
      await createIssue(context, world, world.lead, { title: 'Trois', assigneeId: world.member.id })
    }

    it("liste du plus récent au plus ancien, avec le ticket, l'auteur, la date et l'état de lecture", async () => {
      await fill()

      const rows = await inbox(world.member)

      expect(rows.map((row) => row.issue.title)).toEqual(['Trois', 'Deux', 'Un'])
      expect(rows[0]).toMatchObject({
        kind: 'assigned',
        issue: { key: 'NTA-3', title: 'Trois', projectId: world.projectId, number: 3 },
        actor: { id: world.lead.id, displayName: 'lead' },
        read: false,
      })
      expect(Number.isNaN(Date.parse(rows[0]?.createdAt as string))).toBe(false)
      expect(await count(world.member)).toBe(3)
      expect(await count(world.lead)).toBe(0)
    })

    it('pagine par curseur et filtre les non lues', async () => {
      await fill()
      const first = await send(context, world.member, 'get', '/api/notifications?limit=2')
      const second = await send(
        context,
        world.member,
        'get',
        `/api/notifications?limit=2&cursor=${first.body.nextCursor}`,
      )

      expect(first.body.notifications.map((row: Notification) => row.issue.title)).toEqual([
        'Trois',
        'Deux',
      ])
      expect(second.body.notifications.map((row: Notification) => row.issue.title)).toEqual(['Un'])
      expect(second.body.nextCursor).toBeNull()

      await send(
        context,
        world.member,
        'post',
        `/api/notifications/${first.body.notifications[0].id}/read`,
      )
      const unread = await inbox(world.member, '?unread=true')

      expect(unread.map((row) => row.issue.title)).toEqual(['Deux', 'Un'])
      expect((await inbox(world.member)).find((row) => row.issue.title === 'Trois')?.read).toBe(
        true,
      )
      for (const query of ['?cursor=abc', '?limit=101', '?limit=0', '?unread=oui', '?autre=1']) {
        expect(
          (await send(context, world.member, 'get', `/api/notifications${query}`)).status,
          query,
        ).toBe(400)
      }
    })

    it("marque lue une notification (idempotent) ou toutes ; celle d'un autre compte est inconnue", async () => {
      await fill()
      const [newest] = await inbox(world.member)
      const path = `/api/notifications/${newest?.id}/read`

      const mine = await send(context, world.member, 'post', path)
      const again = await send(context, world.member, 'post', path)
      const theirs = await send(context, world.otherMember, 'post', path)
      const unknown = await send(
        context,
        world.member,
        'post',
        '/api/notifications/00000000-0000-7000-8000-000000000009/read',
      )
      const malformed = await send(
        context,
        world.member,
        'post',
        '/api/notifications/pas-un-id/read',
      )

      expect([mine.status, again.status, theirs.status, unknown.status, malformed.status]).toEqual([
        204, 204, 404, 404, 404,
      ])
      expect(theirs.body).toEqual(unknown.body)
      expect(await count(world.member)).toBe(2)
      expect(
        (await send(context, world.otherMember, 'post', '/api/notifications/read-all')).body,
      ).toEqual({ marked: 0 })
      expect(
        (await send(context, world.member, 'post', '/api/notifications/read-all')).body,
      ).toEqual({ marked: 2 })
      expect(await count(world.member)).toBe(0)
    })

    it("écarte à la lecture les notifications d'un ticket que le compte ne lit plus", async () => {
      await fill()
      expect(await count(world.member)).toBe(3)

      await loseAccess(world.member.id)

      expect(await inbox(world.member)).toEqual([])
      expect(await count(world.member)).toBe(0)
      expect(
        await context.prisma.notification.count({ where: { recipientId: world.member.id } }),
      ).toBe(3)
      expect(
        JSON.stringify((await send(context, world.member, 'get', '/api/notifications')).body),
      ).not.toMatch(/NTA|Trois/)
    })

    it('sert le titre courant du ticket', async () => {
      await fill()
      await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
        version: 1,
        title: 'Renommé',
      })

      expect((await inbox(world.member)).at(-1)?.issue.title).toBe('Renommé')
    })

    it('supprime les notifications lues depuis plus de 90 jours, et elles seules', async () => {
      await fill()
      const rows = await context.prisma.notification.findMany({ orderBy: { createdAt: 'asc' } })
      const day = 24 * 60 * 60 * 1000
      const now = new Date('2027-06-01T12:00:00Z')
      await context.prisma.notification.update({
        where: { id: rows[0]?.id as string },
        data: { readAt: new Date(now.getTime() - 91 * day) },
      })
      await context.prisma.notification.update({
        where: { id: rows[1]?.id as string },
        data: { readAt: new Date(now.getTime() - 89 * day) },
      })
      await context.prisma.notification.update({
        where: { id: rows[2]?.id as string },
        data: { createdAt: new Date(now.getTime() - 200 * day) },
      })

      const removed = await context.app.get(NotificationService).pruneRead(now)

      expect(removed).toBe(1)
      const left = await context.prisma.notification.findMany({ select: { id: true } })
      expect(left.map((row) => row.id).sort()).toEqual([rows[1]?.id, rows[2]?.id].sort())
    })
  })

  describe('courriels', () => {
    it("envoie un courriel d'attribution en français : clé, titre et lien, rien du contenu", async () => {
      await seed()
      await createIssue(context, world, world.lead, {
        title: 'Titre visible',
        description: textDoc('contenu confidentiel'),
        assigneeId: world.member.id,
      })

      expect(context.mail.sent).toHaveLength(1)
      const mail = context.mail.sent[0]
      expect(mail?.to).toBe(`member${SUFFIX}`)
      expect(mail?.subject).toBe('Ticket attribué : NTA-1')
      expect(mail?.text).toContain('NTA-1')
      expect(mail?.text).toContain('Titre visible')
      expect(mail?.text).toContain(`/projets/${world.projectId}/tickets/1`)
      expect(mail?.text).toMatch(/^https?:\/\/|\nhttps?:\/\//)
      expect(mail?.text).not.toContain('confidentiel')
    })

    it('envoie un courriel de mention sans le texte du commentaire, et aucun pour les commentaires et les statuts', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await send(context, world.viewer, 'post', `${world.base}/issues/1/watchers`, {})

      await comment(world.lead, textDoc('simple remarque'))
      await comment(world.lead, mentionDoc(world.otherMember.id, 'Autre'))

      expect(context.mail.sent).toHaveLength(1)
      expect(context.mail.sent[0]?.to).toBe(`othermember${SUFFIX}`)
      expect(context.mail.sent[0]?.subject).toBe('Mention dans NTA-1')
      expect(context.mail.sent[0]?.text).not.toContain('remarque')
      expect(context.mail.sent[0]?.text).toContain('Sujet')
    })

    it("n'envoie rien à qui l'a désactivé, ni à l'auteur, et la notification en application reste", async () => {
      await seed()
      const off = await send(context, world.member, 'patch', '/api/account/notifications', {
        emailOnAssignment: false,
      })
      await createIssue(context, world, world.lead, { title: 'A', assigneeId: world.member.id })
      await createIssue(context, world, world.lead, { title: 'B', assigneeId: world.lead.id })

      expect(off.body).toEqual({ emailOnAssignment: false, emailOnMention: true })
      expect(context.mail.sent).toHaveLength(0)
      expect(await kinds(world.member)).toEqual(['assigned'])
    })

    it("un échec d'envoi est consigné sans faire échouer la requête", async () => {
      await seed()
      context.mail.failing = true

      const created = await createIssue(context, world, world.lead, {
        title: 'A',
        assigneeId: world.member.id,
      })
      const posted = await comment(world.lead, mentionDoc(world.otherMember.id, 'Autre'), 1)

      expect(created.status).toBe(201)
      expect(posted.status).toBe(201)
      expect(context.mail.sent).toHaveLength(0)
      expect(await kinds(world.member)).toEqual(['comment', 'assigned'])
      expect(await kinds(world.otherMember)).toEqual(['mentioned'])
    })

    it('ne prévient pas par courriel un compte qui ne lit plus le projet', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Sujet' })
      await loseAccess(world.otherMember.id)

      const refused = await comment(world.lead, mentionDoc(world.otherMember.id, 'Parti'))

      expect(refused.status).toBe(400)
      expect(context.mail.sent).toHaveLength(0)
    })
  })

  describe('préférences', () => {
    it('sont actives par défaut, se changent une à une et refusent un corps invalide', async () => {
      await seed()

      const initial = await send(context, world.member, 'get', '/api/account/notifications')
      const patched = await send(context, world.member, 'patch', '/api/account/notifications', {
        emailOnMention: false,
      })
      const read = await send(context, world.member, 'get', '/api/account/notifications')
      const other = await send(context, world.otherMember, 'get', '/api/account/notifications')

      expect(initial.body).toEqual({ emailOnAssignment: true, emailOnMention: true })
      expect(patched.body).toEqual({ emailOnAssignment: true, emailOnMention: false })
      expect(read.body).toEqual(patched.body)
      expect(other.body).toEqual(initial.body)
      for (const body of [{}, { emailOnMention: 'oui' }, { autre: true }]) {
        expect(
          (await send(context, world.member, 'patch', '/api/account/notifications', body)).status,
        ).toBe(400)
      }
    })
  })
})
