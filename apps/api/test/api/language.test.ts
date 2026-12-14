import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { NotificationDigestService } from '../../src/notifications/notification-digest.service.js'
import { SettingsService } from '../../src/settings/settings.service.js'
import { PASSWORD, createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import { mentionDoc } from '../support/content.js'
import { person, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@language.example.test'
const KEY = 'LNG'
/** 08:10 à Paris en hiver : l'heure du résumé de l'instance. */
const DIGEST_TIME = new Date('2027-01-15T07:10:00Z')

describe('langue des comptes et des textes du serveur', () => {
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
  })

  afterEach(async () => {
    // Les réglages généraux s'écrivent ensemble : tous repartent, pour ne rien laisser aux fichiers suivants.
    await context.prisma.instanceSetting.deleteMany({ where: { key: { startsWith: 'instance.' } } })
    await context.app.get(SettingsService).invalidate()
    await purgeTickets(context, SUFFIX, [KEY])
    await flushTestValkey(context.valkey.client)
  })

  const speak = (who: Person, language: string) =>
    send(context, who, 'patch', '/api/account/preferences', { language })
  const lastMailTo = (email: string) => context.mail.sent.filter((mail) => mail.to === email).at(-1)

  it('enregistre la langue de la personne et la rend dans la session', async () => {
    const who = await person(context, `pref${SUFFIX}`)

    expect((await speak(who, 'en')).body).toMatchObject({ language: 'en' })
    expect((await send(context, who, 'get', '/api/auth/me')).body.preferences).toMatchObject({
      language: 'en',
    })
    expect((await speak(who, 'es')).status).toBe(400)
    expect((await speak(who, 'fr')).body).toMatchObject({ language: 'fr' })
  })

  it("donne la langue de l'instance aux nouveaux comptes et à leur invitation, sans toucher les comptes existants", async () => {
    const before = await person(context, `before${SUFFIX}`)
    const admin = await signedIn(context, `admin${SUFFIX}`, true)
    const saved = await call(context, 'put', '/api/admin/settings/general', admin.session).send({
      name: 'Jalon',
      timezone: 'Europe/Paris',
      dateFormat: 'long',
      language: 'en',
    })
    expect(saved.status).toBe(204)
    expect((await request(context.server()).get('/api/instance')).body).toMatchObject({
      language: 'en',
    })
    const view = await call(context, 'get', '/api/admin/settings', admin.session)
    expect(view.body.general.language).toEqual({ value: 'en', source: 'database', locked: false })

    const invited = await context.invitations.create({ email: `newcomer${SUFFIX}` })

    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: invited.userId } })).language,
    ).toBe('en')
    expect(
      (await context.prisma.user.findUniqueOrThrow({ where: { id: before.id } })).language,
    ).toBe('fr')
    expect(lastMailTo(`newcomer${SUFFIX}`)?.subject).toBe('Invitation to join Jalon')
    expect(lastMailTo(`newcomer${SUFFIX}`)?.text).toContain('This link can be used only once')
  })

  it("garde la langue enregistrée quand l'enregistrement des réglages généraux ne la donne pas", async () => {
    const admin = await signedIn(context, `keeper${SUFFIX}`, true)
    const general = { name: 'Jalon', timezone: 'Europe/Paris', dateFormat: 'long' }
    await call(context, 'put', '/api/admin/settings/general', admin.session).send({
      ...general,
      language: 'en',
    })
    await call(context, 'put', '/api/admin/settings/general', admin.session).send(general)

    expect((await request(context.server()).get('/api/instance')).body.language).toBe('en')
  })

  describe('courriels de notification', () => {
    beforeEach(async () => {
      world = await seedTicketWorld(context, SUFFIX, KEY)
    })

    it("écrit chaque courriel dans la langue de qui le reçoit, jamais dans celle de l'auteur", async () => {
      await speak(world.member, 'en')
      await speak(world.otherMember, 'en')
      await createIssue(context, world, world.lead, {
        title: 'Traduire',
        assigneeId: world.member.id,
      })
      await send(context, world.member, 'post', `${world.base}/issues/1/comments`, {
        body: mentionDoc(world.viewer.id, 'Lecteur'),
      })
      await send(context, world.lead, 'post', `${world.base}/issues/1/comments`, {
        body: mentionDoc(world.otherMember.id, 'Autre'),
      })

      const assigned = context.mail.sent.find((mail) => mail.subject.startsWith('Ticket assigned'))
      expect(assigned?.to).toBe(world.member.email)
      expect(assigned?.subject).toBe(`Ticket assigned: ${KEY}-1`)
      expect(assigned?.text).toContain(`Ticket ${KEY}-1 has been assigned to you: Traduire`)
      expect(assigned?.text).toContain('Notification preferences: ')
      expect(lastMailTo(world.viewer.email)?.subject).toBe(`Mention dans ${KEY}-1`)
      expect(lastMailTo(world.otherMember.email)?.subject).toBe(`Mention in ${KEY}-1`)
    })

    it('écrit le résumé quotidien dans la langue de la personne', async () => {
      await speak(world.member, 'en')
      await send(context, world.member, 'patch', '/api/account/notifications', { digest: true })
      await createIssue(context, world, world.lead, {
        title: 'Premier',
        assigneeId: world.member.id,
      })

      expect(await context.app.get(NotificationDigestService).sendDue(DIGEST_TIME)).toBe(1)

      const mail = lastMailTo(world.member.email)
      expect(mail?.subject).toBe('Summary of your Jalon notifications')
      expect(mail?.text).toContain('Here is what happened on Jalon since your last summary:')
      expect(mail?.text).toContain(`assigned you ${KEY}-1: Premier`)
      expect(mail?.text).toMatch(/- \d{1,2} [A-Z][a-z]+ \d{4} at \d{2}:\d{2}: lead assigned you/)
    })

    it("nomme les fichiers exportés dans la langue de l'appelant", async () => {
      await speak(world.lead, 'en')
      await send(context, world.admin, 'patch', world.base, { timeTrackingEnabled: true })

      const calendar = await send(
        context,
        world.lead,
        'get',
        `${world.base}/calendar/export?from=2027-03-01&to=2027-03-31`,
      )
      const personal = await send(
        context,
        world.lead,
        'get',
        '/api/me/calendar/export?from=2027-03-01&to=2027-03-31',
      )
      const time = await send(
        context,
        world.lead,
        'get',
        `${world.base}/reports/time/export?from=2026-11-01&to=2026-11-30`,
      )
      const french = await send(
        context,
        world.member,
        'get',
        '/api/me/calendar/export?from=2027-03-01&to=2027-03-31',
      )

      expect(calendar.headers['content-disposition']).toContain(
        `filename="${KEY}-calendar-2027-03-01.ics"`,
      )
      expect(personal.headers['content-disposition']).toContain(
        'filename="my-tickets-calendar-2027-03-01.ics"',
      )
      expect(time.headers['content-disposition']).toContain(
        `filename="${KEY}-time-2026-11-01-2026-11-30.csv"`,
      )
      expect(french.headers['content-disposition']).toContain(
        'filename="mes-tickets-calendrier-2027-03-01.ics"',
      )
    })
  })

  describe('courriels de compte', () => {
    it("écrit la réinitialisation, le changement d'adresse et le courriel d'essai dans la langue du compte", async () => {
      const admin = await signedIn(context, `resetter${SUFFIX}`, true)
      const target = await signedIn(context, `target${SUFFIX}`)
      await context.prisma.user.update({
        where: { id: target.userId },
        data: { language: 'en' },
      })

      await call(context, 'post', '/api/account/email/change', target.session).send({
        currentPassword: PASSWORD,
        newEmail: `moved${SUFFIX}`,
      })
      await expect
        .poll(() => context.mail.sent.filter((mail) => mail.to.endsWith(SUFFIX)).length)
        .toBe(2)
      expect(lastMailTo(target.email)?.subject).toBe('Address change requested on Jalon')
      expect(lastMailTo(`moved${SUFFIX}`)?.subject).toBe('Confirm your new Jalon address')

      await context.invitations.createReset({ email: target.email, requestedById: admin.userId })
      expect(lastMailTo(target.email)?.subject).toBe('Reset of your Jalon access')

      await context.prisma.user.update({ where: { id: admin.userId }, data: { language: 'en' } })
      await call(context, 'post', '/api/admin/settings/mail/test', admin.session)
      expect(lastMailTo(admin.email)?.subject).toBe('Jalon mail test')
    })
  })
})
