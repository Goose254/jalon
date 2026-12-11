import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { enableSprints, finish, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@calendar.example.test'
const SUFFIX_B = '@calendar-b.example.test'

type CalendarBody = {
  from: string
  to: string
  today: string
  total: number
  issues: { key: string; dueDate: string | null; editable: boolean; projectId: string }[]
  undated: { total: number; issues: { key: string }[] }
  sprints: { name: string; startDate: string; endDate: string }[]
  versions: { name: string; releaseDate: string }[]
}

const todayIn = (timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const keysOf = (body: CalendarBody): string[] => body.issues.map((issue) => issue.key).sort()

describe('calendrier des tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['CAL'])
    await purgeTickets(context, SUFFIX_B, ['CALB', 'CALC'])
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'CAL')
  }
  const read = (query: string, who: Person = world.lead) =>
    send(context, who, 'get', `${world.base}/calendar${query}`)

  it('prend les bornes comme comprises et ajoute les tickets dont la période chevauche', async () => {
    await seed()
    await ticket(context, world, { title: 'Veille', dueDate: '2027-02-28' })
    await ticket(context, world, { title: 'Premier', dueDate: '2027-03-01' })
    await ticket(context, world, { title: 'Dernier', dueDate: '2027-03-31' })
    await ticket(context, world, { title: 'Lendemain', dueDate: '2027-04-01' })
    await ticket(context, world, {
      title: 'Période',
      startDate: '2027-02-20',
      dueDate: '2027-04-10',
    })

    const response = await read('?from=2027-03-01&to=2027-03-31')
    const body = response.body as CalendarBody

    expect(response.status).toBe(200)
    expect(body).toMatchObject({ from: '2027-03-01', to: '2027-03-31', total: 3 })
    expect(keysOf(body)).toEqual(['CAL-2', 'CAL-3', 'CAL-5'])
  })

  it('refuse une période absente, inversée, trop longue ou un filtre inconnu, et sert 62 jours', async () => {
    await seed()

    const statuses = await Promise.all(
      [
        '',
        '?from=2027-03-01',
        '?from=2027-03-31&to=2027-03-01',
        '?from=2027-03-01&to=2027-05-02',
        '?from=2027-02-30&to=2027-03-01',
        '?from=2027-03-01&to=2027-03-31&priority=high',
        '?from=2027-03-01&to=2027-05-01',
      ].map(async (query) => (await read(query)).status),
    )

    expect(statuses).toEqual([400, 400, 400, 400, 400, 400, 200])
  })

  it('exclut les tickets archivés et applique les filtres de la liste', async () => {
    await seed()
    await ticket(context, world, { title: 'Actif', dueDate: '2027-03-05' })
    const archived = await ticket(context, world, { title: 'Archivé', dueDate: '2027-03-06' })
    await ticket(context, world, { title: 'Bug', dueDate: '2027-03-07', typeId: world.types.Bug })
    await finish(context, world, 3)
    await context.prisma.issue.update({
      where: { id: archived.id },
      data: { archivedAt: new Date() },
    })

    const all = (await read('?from=2027-03-01&to=2027-03-31')).body as CalendarBody
    const bugs = (await read(`?from=2027-03-01&to=2027-03-31&type=${world.types.Bug}`))
      .body as CalendarBody
    const open = (await read('?from=2027-03-01&to=2027-03-31&category=todo&category=in_progress'))
      .body as CalendarBody

    expect(keysOf(all)).toEqual(['CAL-1', 'CAL-3'])
    expect(keysOf(bugs)).toEqual(['CAL-3'])
    expect(keysOf(open)).toEqual(['CAL-1'])
  })

  it('plafonne à 500 tickets et donne le total', async () => {
    await seed()
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId, category: 'todo' },
    })
    await context.prisma.issue.createMany({
      data: Array.from({ length: 501 }, (_, index) => ({
        projectId: world.projectId,
        number: index + 1,
        typeId: world.types['Tâche'],
        statusId: status.id,
        title: `Masse ${index}`,
        dueDate: new Date('2027-03-10T00:00:00.000Z'),
      })),
    })

    const body = (await read('?from=2027-03-01&to=2027-03-31')).body as CalendarBody

    expect(body.total).toBe(501)
    expect(body.issues).toHaveLength(500)
  })

  it('sert les sprints qui chevauchent, les versions datées dedans et les tickets non terminés sans échéance', async () => {
    await seed()
    await enableSprints(context, world)
    await sprint(context, world, 'Avant', { startDate: '2027-02-01', endDate: '2027-02-14' })
    await sprint(context, world, 'Pont', { startDate: '2027-02-22', endDate: '2027-03-05' })
    await sprint(context, world, 'Fin', { startDate: '2027-03-29', endDate: '2027-04-09' })
    for (const [name, releaseDate] of [
      ['1.0', '2027-03-01'],
      ['2.0', '2027-04-01'],
    ] as const) {
      await send(context, world.lead, 'post', `${world.base}/versions`, { name, releaseDate })
    }
    await ticket(context, world, { title: 'Sans date' })
    await ticket(context, world, { title: 'Sans date, terminé' })
    await finish(context, world, 2)

    const body = (await read('?from=2027-03-01&to=2027-03-31')).body as CalendarBody

    expect(body.sprints.map((entry) => entry.name)).toEqual(['Pont', 'Fin'])
    expect(body.versions).toEqual([
      expect.objectContaining({ name: '1.0', releaseDate: '2027-03-01' }),
    ])
    expect(body.undated).toEqual({ total: 1, issues: [expect.objectContaining({ key: 'CAL-1' })] })
  })

  it('cache le projet à qui ne le lit pas et ne laisse modifier qu aux porteurs du droit', async () => {
    await seed()
    await ticket(context, world, { title: 'Un', dueDate: '2027-03-05' })

    const outsider = await read('?from=2027-03-01&to=2027-03-31', world.outsider)
    const viewer = (await read('?from=2027-03-01&to=2027-03-31', world.viewer)).body as CalendarBody
    const lead = (await read('?from=2027-03-01&to=2027-03-31', world.lead)).body as CalendarBody

    expect(outsider.status).toBe(404)
    expect(viewer.issues[0]?.editable).toBe(false)
    expect(lead.issues[0]?.editable).toBe(true)
  })

  it.each([
    ['UTC-11', 'Pacific/Pago_Pago'],
    ['UTC+13', 'Pacific/Tongatapu'],
  ])('garde chaque ticket sur son jour pour une personne en %s', async (_label, timeZone) => {
    await seed()
    await context.prisma.user.update({ where: { id: world.lead.id }, data: { timeZone } })
    await ticket(context, world, { title: 'Le premier', dueDate: '2027-03-01' })
    await ticket(context, world, { title: 'Le dernier', dueDate: '2027-03-31' })

    const first = (await read('?from=2027-03-01&to=2027-03-01')).body as CalendarBody
    const last = (await read('?from=2027-03-31&to=2027-03-31')).body as CalendarBody

    expect(first.issues.map((issue) => [issue.key, issue.dueDate])).toEqual([
      ['CAL-1', '2027-03-01'],
    ])
    expect(last.issues.map((issue) => [issue.key, issue.dueDate])).toEqual([
      ['CAL-2', '2027-03-31'],
    ])
    expect(first.today).toBe(todayIn(timeZone))
  })

  describe('calendrier personnel', () => {
    it('sert les tickets assignés à l appelant dans les projets qu il lit, jamais ceux d un projet illisible', async () => {
      await seed()
      const second = await seedTicketWorld(context, SUFFIX_B, 'CALB')
      const hidden = await seedTicketWorld(context, `.c${SUFFIX_B}`, 'CALC')
      const me = world.member
      await grantRole(
        context.prisma,
        { type: 'user', id: me.id },
        'project-member',
        second.projectId,
      )
      await createIssue(context, world, world.admin, {
        title: 'A',
        dueDate: '2027-03-02',
        assigneeId: me.id,
      })
      await createIssue(context, world, world.admin, { title: 'Autre', dueDate: '2027-03-02' })
      await createIssue(context, second, second.admin, {
        title: 'B',
        dueDate: '2027-03-03',
        assigneeId: me.id,
      })
      const secret = await createIssue(context, hidden, hidden.admin, {
        title: 'C',
        dueDate: '2027-03-04',
      })
      await context.prisma.issue.update({
        where: { id: secret.body.id as string },
        data: { assigneeId: me.id },
      })

      const response = await send(
        context,
        me,
        'get',
        '/api/me/calendar?from=2027-03-01&to=2027-03-31',
      )
      const body = response.body as CalendarBody

      expect(response.status).toBe(200)
      expect(keysOf(body)).toEqual(['CAL-1', 'CALB-1'])
      expect(body.sprints).toEqual([])
      expect(body.issues.every((issue) => issue.editable)).toBe(true)
    })

    it('refuse un filtre que la vue personnelle ne prend pas', async () => {
      await seed()

      const response = await send(
        context,
        world.member,
        'get',
        `/api/me/calendar?from=2027-03-01&to=2027-03-31&project=${world.projectId}`,
      )

      expect(response.status).toBe(400)
    })
  })
})
