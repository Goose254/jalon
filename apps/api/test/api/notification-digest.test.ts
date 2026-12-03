import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { NotificationDigestService } from '../../src/notifications/notification-digest.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { mentionDoc } from '../support/content.js'
import { joinSpace, newPage, newSpace, purgeSpaces } from '../support/documents.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@notification-digest.example.test'
const KEY = 'NDG'
const SPACE = 'NDS'
/** 08:10 à Paris en hiver : l'heure du résumé de l'instance (fuseau d'origine). */
const DIGEST_TIME = new Date('2027-01-15T07:10:00Z')
const MORNING_OFF = new Date('2027-01-15T11:00:00Z')

describe('résumé quotidien', () => {
  let context: AccountsContext
  let world: TicketWorld
  let digests: NotificationDigestService

  beforeAll(async () => {
    context = await createAccountsApp()
    digests = context.app.get(NotificationDigestService)
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    context.mail.sent.length = 0
    world = await seedTicketWorld(context, SUFFIX, KEY)
    await send(context, world.member, 'patch', '/api/account/notifications', { digest: true })
  })

  afterEach(async () => {
    await purgeSpaces(context, [SPACE])
    await purgeTickets(context, SUFFIX, [KEY])
    await flushTestValkey(context.valkey.client)
  })

  const assign = (title: string) =>
    createIssue(context, world, world.lead, { title, assigneeId: world.member.id })
  const pending = (who: Person): Promise<number> =>
    context.prisma.notification.count({ where: { recipientId: who.id, digestPending: true } })

  it('remplace les courriels immédiats par un seul courriel qui liste tout, sans le contenu, avec le pied des préférences', async () => {
    await assign('Premier')
    await assign('Second')

    expect(context.mail.sent).toHaveLength(0)
    expect(await pending(world.member)).toBe(2)

    const sent = await digests.sendDue(DIGEST_TIME)

    expect(sent).toBe(1)
    expect(context.mail.sent).toHaveLength(1)
    const mail = context.mail.sent[0]
    expect(mail?.to).toBe(world.member.email)
    expect(mail?.text).toContain('NDG-1 : Premier')
    expect(mail?.text).toContain('NDG-2 : Second')
    expect(mail?.text).toContain(`/projets/${world.projectId}/tickets/1`)
    expect(mail?.text).toMatch(
      /Préférences de notification : https?:\/\/\S+\/compte\/notifications/,
    )
    expect(await pending(world.member)).toBe(0)
  })

  it("ne part pas hors de l'heure du résumé, et n'envoie rien quand il n'y a rien", async () => {
    await assign('Premier')

    const early = await digests.sendDue(MORNING_OFF)
    expect(early).toBe(0)
    expect(await pending(world.member)).toBe(1)

    await digests.sendDue(DIGEST_TIME)
    context.mail.sent.length = 0
    const empty = await digests.sendDue(new Date(DIGEST_TIME.getTime() + 10 * 60_000))

    expect(empty).toBe(0)
    expect(context.mail.sent).toHaveLength(0)
  })

  it("un seul résumé par jour, même quand le passage se répète pendant l'heure", async () => {
    await assign('Premier')
    await digests.sendDue(DIGEST_TIME)
    await assign('Autre')

    const second = await digests.sendDue(new Date(DIGEST_TIME.getTime() + 25 * 60_000))

    expect(second).toBe(0)
    expect(context.mail.sent).toHaveLength(1)
    expect(await pending(world.member)).toBe(1)
  })

  it("revérifie la lisibilité à l'envoi : un ticket ou une page que la personne ne lit plus est écarté", async () => {
    const space = await newSpace(context, SPACE, world.admin)
    await joinSpace(context, world.member, 'space-member', space.id)
    const page = await newPage(context, space.id, 'Page perdue', null, world.admin)
    await assign('Ticket visible')
    await send(context, world.admin, 'post', `/api/pages/${page}/comments`, {
      body: mentionDoc(world.member.id, 'M'),
    })
    await context.prisma.roleBinding.deleteMany({
      where: { principalId: world.member.id, scopeType: 'space' },
    })
    await (
      await import('../../src/authz/authz.service.js')
    ).AuthzService.prototype.bumpVersion.call(
      context.app.get((await import('../../src/authz/authz.service.js')).AuthzService),
    )

    await digests.sendDue(DIGEST_TIME)

    expect(context.mail.sent).toHaveLength(1)
    expect(context.mail.sent[0]?.text).toContain('Ticket visible')
    expect(context.mail.sent[0]?.text).not.toContain('Page perdue')
    expect(await context.prisma.pageNotification.count({ where: { digestPending: true } })).toBe(0)
  })

  it("rien ne part quand plus rien n'est lisible, et la personne n'est pas datée comme servie", async () => {
    await assign('Perdu')
    await context.prisma.roleBinding.deleteMany({ where: { principalId: world.member.id } })
    await (
      await import('../../src/authz/authz.service.js')
    ).AuthzService.prototype.bumpVersion.call(
      context.app.get((await import('../../src/authz/authz.service.js')).AuthzService),
    )

    const sent = await digests.sendDue(DIGEST_TIME)

    expect(sent).toBe(0)
    expect(context.mail.sent).toHaveLength(0)
    expect(await pending(world.member)).toBe(0)
    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: world.member.id } }))
        .digestSentAt,
    ).toBeNull()
  })

  it("garde la ligne en application masquée quand seule la mise en résumé la demande, et l'efface à la désactivation du résumé", async () => {
    await send(context, world.member, 'patch', '/api/account/notifications', {
      kinds: { assigned: { inApp: false } },
    })
    await assign('Discret')

    const hidden = await context.prisma.notification.findFirstOrThrow({
      where: { recipientId: world.member.id },
    })
    expect(hidden).toMatchObject({ inApp: false, digestPending: true })
    expect(hidden.readAt).not.toBeNull()
    expect(
      (await send(context, world.member, 'get', '/api/notifications')).body.notifications,
    ).toEqual([])

    await send(context, world.member, 'patch', '/api/account/notifications', { digest: false })

    expect(await pending(world.member)).toBe(0)
    expect(await digests.sendDue(DIGEST_TIME)).toBe(0)
  })

  it('écrit les dates avec le fuseau et le format de la personne', async () => {
    await send(context, world.member, 'patch', '/api/account/preferences', {
      timeZone: 'Asia/Tokyo',
      dateFormat: 'short',
    })
    await assign('Daté')
    const row = await context.prisma.notification.findFirstOrThrow({
      where: { recipientId: world.member.id },
    })

    await digests.sendDue(DIGEST_TIME)

    const expected = new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Asia/Tokyo',
    }).format(row.createdAt)
    expect(context.mail.sent[0]?.text).toContain(`- ${expected} :`)
  })

  it('une personne sans résumé garde ses courriels immédiats, et la tâche de maintenance envoie les résumés', async () => {
    await assign('Pour le résumé')
    await send(context, world.otherMember, 'get', '/api/account/notifications')
    await createIssue(context, world, world.lead, {
      title: 'Immédiat',
      assigneeId: world.otherMember.id,
    })

    const result = await context.app
      .get(MaintenanceRunner)
      .runJob('notifications.send-digests', DIGEST_TIME)

    expect(context.mail.sent.map((mail) => mail.to)).toEqual([
      world.otherMember.email,
      world.member.email,
    ])
    expect(result).toMatchObject({ status: 'ok', count: 1 })
  })

  it("un échec d'envoi garde les événements pour le passage suivant", async () => {
    await assign('Retenu')
    context.mail.failing = true

    expect(await digests.sendDue(DIGEST_TIME)).toBe(0)
    expect(await pending(world.member)).toBe(1)

    context.mail.failing = false
    expect(await digests.sendDue(new Date(DIGEST_TIME.getTime() + 20 * 60_000))).toBe(1)
    expect(await pending(world.member)).toBe(0)
  })
})
