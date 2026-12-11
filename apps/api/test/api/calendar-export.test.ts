import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import type { Person } from '../support/people.js'
import { enableSprints, sprint, ticket } from '../support/planning.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@calendar-export.example.test'

/** Les lignes logiques d'un fichier iCalendar : les suites (CRLF puis une espace) rejoignent leur ligne. */
const unfold = (text: string): string[] =>
  text
    .replaceAll('\r\n ', '')
    .split('\r\n')
    .filter((line) => line !== '')

/** La valeur d'un texte iCalendar, échappements retirés. */
const unescape = (value: string): string =>
  value.replace(/\\([\\;,nN])/g, (_match, char: string) =>
    char === 'n' || char === 'N' ? '\n' : char,
  )

/** Les événements du fichier, chacun en propriétés `NOM;PARAMS` vers valeur. */
const events = (text: string): Record<string, string>[] => {
  const found: Record<string, string>[] = []
  let current: Record<string, string> | null = null
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') {
      current = {}
    } else if (line === 'END:VEVENT' && current !== null) {
      found.push(current)
      current = null
    } else if (current !== null) {
      const colon = line.indexOf(':')
      current[line.slice(0, colon)] = line.slice(colon + 1)
    }
  }

  return found
}

describe('export iCalendar du calendrier', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['ICS'])
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'ICS')
  }
  const download = (path: string, who: Person = world.lead) =>
    call(context, 'get', path, who.cookie).buffer(true)

  it('sert des événements d une journée, échappés, repliés à 75 octets, avec un lien vers le ticket', async () => {
    await seed()
    const tricky = await ticket(context, world, {
      title: 'Virgule, point-virgule; barre \\ fin',
      dueDate: '2027-03-01',
    })
    await context.prisma.issue.update({
      where: { id: tricky.id },
      data: { title: 'Virgule, point-virgule; barre \\ et\nretour' },
    })
    const long = "Évaluer les crédits de l'équipe à Noël : \u6f22\u5b57 \u{1F4C5} et accents éèàùç "
      .repeat(3)
      .trim()
    await ticket(context, world, { title: long, dueDate: '2027-03-31' })
    await ticket(context, world, { title: 'Hors période', dueDate: '2027-04-01' })
    await enableSprints(context, world)
    await sprint(context, world, 'Sprint 4', { startDate: '2027-03-08', endDate: '2027-03-19' })

    const response = await download(`${world.base}/calendar/export?from=2027-03-01&to=2027-03-31`)
    const text = String(response.text)

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/calendar')
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="ICS-calendrier-2027-03-01\.ics"/,
    )
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
    for (const line of text.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75)
    }
    // Aucun caractère n'est coupé : chaque ligne physique est de l'UTF-8 valide.
    expect(text).not.toContain('�')

    const [first, second, band] = events(text)
    expect(events(text)).toHaveLength(3)
    expect(first).toMatchObject({
      UID: `issue-${tricky.id}@${new URL(TEST_APP_ORIGIN).host}`,
      'DTSTART;VALUE=DATE': '20270301',
      'DTEND;VALUE=DATE': '20270302',
      URL: expect.stringMatching(new RegExp(`/projets/${world.projectId}/tickets/1$`)),
    })
    expect(unescape(first?.['SUMMARY'] ?? '')).toBe(
      'ICS-1 Virgule, point-virgule; barre \\ et\nretour',
    )
    expect(first?.['SUMMARY']).toContain('Virgule\\, point-virgule\\; barre \\\\ et\\nretour')
    expect(unescape(first?.['DESCRIPTION'] ?? '')).toBe('ICS-1 - À faire')
    expect(unescape(second?.['SUMMARY'] ?? '')).toBe(`ICS-2 ${long}`)
    expect(second).toMatchObject({
      'DTSTART;VALUE=DATE': '20270331',
      'DTEND;VALUE=DATE': '20270401',
    })
    expect(band).toMatchObject({
      SUMMARY: 'Sprint 4',
      'DTSTART;VALUE=DATE': '20270308',
      'DTEND;VALUE=DATE': '20270320',
    })
  })

  it('garde le même UID d un export à l autre', async () => {
    await seed()
    await ticket(context, world, { title: 'Stable', dueDate: '2027-03-05' })
    const path = `${world.base}/calendar/export?from=2027-03-01&to=2027-03-31`

    const uid = (text: string): string | undefined => events(text)[0]?.['UID']

    expect(uid(String((await download(path)).text))).toBe(uid(String((await download(path)).text)))
  })

  it('est une lecture auditée : qui, quelle période, quel filtre, combien d événements', async () => {
    await seed()
    await ticket(context, world, { title: 'Un', dueDate: '2027-03-05' })
    await ticket(context, world, { title: 'Deux', dueDate: '2027-03-06', typeId: world.types.Bug })

    await download(
      `${world.base}/calendar/export?from=2027-03-01&to=2027-03-31&type=${world.types.Bug}`,
    )

    const audited = await context.prisma.auditEvent.findMany({
      where: { action: 'issue.export', targetId: world.projectId },
    })
    expect(audited).toHaveLength(1)
    expect(audited[0]).toMatchObject({
      actorId: world.lead.id,
      data: {
        format: 'ics',
        rows: 1,
        from: '2027-03-01',
        to: '2027-03-31',
        filter: { type: [world.types.Bug] },
      },
    })
  })

  it('suit la permission de la vue : 404 hors du projet, 200 pour un lecteur, 401 sans session', async () => {
    await seed()
    const path = `${world.base}/calendar/export?from=2027-03-01&to=2027-03-31`

    const outsider = await download(path, world.outsider)
    const viewer = await download(path, world.viewer)
    const anonymous = await call(context, 'get', path)
    const invalid = await download(`${world.base}/calendar/export?from=2027-03-01&to=2027-06-01`)

    expect([outsider.status, viewer.status, anonymous.status, invalid.status]).toEqual([
      404, 200, 401, 400,
    ])
  })

  it('exporte les tickets assignés à l appelant, audités sur son compte', async () => {
    await seed()
    await createIssue(context, world, world.admin, {
      title: 'À moi',
      dueDate: '2027-03-05',
      assigneeId: world.member.id,
    })
    await createIssue(context, world, world.admin, { title: 'Pas à moi', dueDate: '2027-03-05' })

    const response = await download(
      '/api/me/calendar/export?from=2027-03-01&to=2027-03-31',
      world.member,
    )

    expect(response.status).toBe(200)
    expect(response.headers['content-disposition']).toMatch(
      /mes-tickets-calendrier-2027-03-01\.ics/,
    )
    expect(events(String(response.text)).map((event) => unescape(event['SUMMARY'] ?? ''))).toEqual([
      'ICS-1 À moi',
    ])
    const audited = await context.prisma.auditEvent.findMany({
      where: { action: 'issue.export', targetId: world.member.id },
    })
    expect(audited[0]).toMatchObject({ targetType: 'user', data: { format: 'ics', rows: 1 } })
  })
})
