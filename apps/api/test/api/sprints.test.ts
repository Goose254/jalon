import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import {
  DAY_1,
  DAY_2,
  enableSprints,
  finish,
  history,
  readTicket,
  sprint,
  ticket,
} from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@sprints.example.test'
const OTHER_SUFFIX = '@sprintsother.example.test'
const KEYS = ['SPR', 'SPQ']

describe('planification : sprints', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await cleanUp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  const cleanUp = async (): Promise<void> => {
    await purgeTickets(context, SUFFIX, KEYS)
    await purgeTickets(context, OTHER_SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  }

  afterEach(cleanUp)

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'SPR')
    await enableSprints(context, world)
  }
  const path = (suffix = ''): string => `${world.base}/sprints${suffix}`
  const asLead = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    suffix: string,
    body?: object,
  ) => send(context, world.lead, method, path(suffix), body)
  const start = (id: string, dates = { startDate: DAY_1, endDate: DAY_2 }) =>
    asLead('post', `/${id}/start`, dates)
  const complete = (id: string, moveTo = 'backlog') => asLead('post', `/${id}/complete`, { moveTo })
  const addTo = (id: string, ...numbers: number[]) =>
    Promise.all(numbers.map((number) => readTicket(context, world, number))).then((tickets) =>
      asLead('post', `/${id}/issues`, { issueIds: tickets.map((entry) => entry.id) }),
    )
  const audits = async (): Promise<string[]> =>
    (
      await context.prisma.auditEvent.findMany({
        where: { data: { path: ['projectId'], equals: world.projectId } },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      })
    ).map((row) => row.action)

  it('les sprints sont éteints par défaut : on ne crée rien, on les allume (audit) puis on les liste', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'SPR')

    const refused = await asLead('post', '', { name: 'Sprint 1' })
    const off = await asLead('get', '')
    const on = await enableSprints(context, world)
    const again = await enableSprints(context, world)
    const created = await asLead('post', '', { name: 'Sprint 1', goal: 'Livrer' })

    expect(refused.status).toBe(409)
    expect(refused.body.reason).toBe('sprints_disabled')
    expect(off.body).toEqual({ enabled: false, sprints: [] })
    expect([on.status, on.body, again.body]).toEqual([200, { enabled: true }, { enabled: true }])
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      name: 'Sprint 1',
      goal: 'Livrer',
      state: 'planned',
      totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
    })
    expect(await audits()).toEqual(['project.sprints_enabled', 'sprint.create'])
  })

  it('une personne sans sprint.manage ne gère aucun sprint', async () => {
    await seed()
    const planned = await sprint(context, world)

    for (const who of [world.member, world.viewer]) {
      const responses = await Promise.all([
        send(context, who, 'post', path(), { name: 'X' }),
        send(context, who, 'patch', path(`/${planned.id}`), { name: 'X' }),
        send(context, who, 'delete', path(`/${planned.id}`)),
        send(context, who, 'post', path(`/${planned.id}/start`), {
          startDate: DAY_1,
          endDate: DAY_2,
        }),
        send(context, who, 'put', path('/enabled'), { enabled: false }),
      ])
      expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403, 403])
    }
  })

  it("range plusieurs tickets d'un coup dans un sprint, refuse les epics, et un ticket n'a qu'un sprint (historique)", async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    const a = await ticket(context, world, { title: 'A' })
    const b = await ticket(context, world, { title: 'B' })
    const epic = await ticket(context, world, { title: 'Epic', typeId: world.types.Epic })

    const added = await addTo(one.id, a.number, b.number)
    const withEpic = await addTo(one.id, epic.number)
    const moved = await addTo(two.id, a.number)
    const unknown = await asLead('post', `/${two.id}/issues`, { issueIds: [two.id] })

    expect(added.status).toBe(200)
    expect(added.body.totals.issues).toBe(2)
    expect([withEpic.status, withEpic.body.reason]).toEqual([409, 'epic_in_sprint'])
    expect(moved.body.totals.issues).toBe(1)
    expect(unknown.status).toBe(400)
    expect((await readTicket(context, world, a.number)).sprint).toMatchObject({ id: two.id })
    expect(
      (await history(context, world, a.number)).filter((row) => row.field === 'sprint'),
    ).toMatchObject([
      { field: 'sprint', before: null, after: { id: one.id, name: 'Un' } },
      { field: 'sprint', before: { id: one.id, name: 'Un' }, after: { id: two.id, name: 'Deux' } },
    ])
    expect((await readTicket(context, world, b.number)).version).toBe(2)
  })

  it('retire des tickets du sprint avec une ligne d historique, et refuse ceux qui ne sont pas dans ce sprint', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const a = await ticket(context, world, { title: 'A' })
    const b = await ticket(context, world, { title: 'B' })
    await addTo(one.id, a.number)

    const stranger = await asLead('post', `/${one.id}/issues/remove`, { issueIds: [b.id] })
    const removed = await asLead('post', `/${one.id}/issues/remove`, { issueIds: [a.id] })

    expect(stranger.status).toBe(400)
    expect(removed.body.totals.issues).toBe(0)
    expect((await readTicket(context, world, a.number)).sprint).toBeNull()
    expect((await history(context, world, a.number)).at(-1)).toMatchObject({
      field: 'sprint',
      before: { id: one.id, name: 'Un' },
      after: null,
    })
  })

  it('démarre avec deux dates dont la fin suit le début, et prend la photo de départ dans la même transaction', async () => {
    await seed()
    const planned = await sprint(context, world)
    const a = await ticket(context, world, { title: 'A', points: 5 })
    const b = await ticket(context, world, { title: 'B', points: 3.5 })
    await addTo(planned.id, a.number, b.number)

    const noDates = await asLead('post', `/${planned.id}/start`, {})
    const oneDate = await asLead('post', `/${planned.id}/start`, { startDate: DAY_1 })
    const backwards = await asLead('post', `/${planned.id}/start`, {
      startDate: DAY_2,
      endDate: DAY_1,
    })
    const started = await start(planned.id)

    expect([noDates.status, oneDate.status, backwards.status]).toEqual([400, 400, 400])
    expect(started.body).toMatchObject({
      state: 'active',
      startDate: DAY_1,
      endDate: DAY_2,
      totals: { issues: 2, points: 8.5 },
    })
    expect(started.body.startedAt).toEqual(expect.any(String))
    const snapshot = await context.prisma.sprintIssueSnapshot.findMany({
      where: { sprintId: planned.id, phase: 'start' },
      select: { issueKey: true, points: true, done: true },
      orderBy: { issueKey: 'asc' },
    })
    expect(snapshot.map((row) => [row.issueKey, row.points?.toNumber(), row.done])).toEqual([
      ['SPR-1', 5, false],
      ['SPR-2', 3.5, false],
    ])
    expect((await audits()).at(-1)).toBe('sprint.start')
    const again = await start(planned.id)
    expect([again.status, again.body.reason]).toEqual([409, 'sprint_not_planned'])
  })

  it('refuse un second sprint actif, et deux démarrages simultanés ne laissent passer qu un seul', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    const three = await sprint(context, world, 'Trois')
    await start(one.id)

    const second = await start(two.id)
    await asLead('post', `/${one.id}/complete`, {})
    const [x, y] = await Promise.all([start(two.id), start(three.id)])

    expect([second.status, second.body.reason]).toEqual([409, 'sprint_already_active'])
    expect([x.status, y.status].sort()).toEqual([200, 409])
    const active = await context.prisma.sprint.count({
      where: { projectId: world.projectId, state: 'active' },
    })
    expect(active).toBe(1)
  })

  it('la base elle-même refuse deux sprints actifs dans un projet (index unique partiel)', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    await context.prisma.sprint.update({ where: { id: one.id }, data: { state: 'active' } })

    await expect(
      context.prisma.sprint.update({ where: { id: two.id }, data: { state: 'active' } }),
    ).rejects.toMatchObject({ code: 'P2002' })
  })

  it('clôt le sprint : photo de fin, non terminés vers le backlog ou un sprint planifié, terminés gardés', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const next = await sprint(context, world, 'Suivant')
    const done = await ticket(context, world, { title: 'Fini', points: 2 })
    const open = await ticket(context, world, { title: 'Ouvert', points: 3 })
    const later = await ticket(context, world, { title: 'Plus tard', points: 1 })
    await addTo(one.id, done.number, open.number, later.number)
    await start(one.id)
    await send(context, world.admin, 'patch', `${world.base}/issues/${done.number}`, { points: 2 })
    await finish(context, world, done.number)

    const toPlanned = await complete(one.id, next.id)

    expect(toPlanned.body).toMatchObject({ state: 'closed', totals: { issues: 1, points: 2 } })
    expect((await readTicket(context, world, done.number)).sprint).toMatchObject({
      id: one.id,
      state: 'closed',
    })
    expect((await readTicket(context, world, open.number)).sprint).toMatchObject({ id: next.id })
    expect((await history(context, world, open.number)).at(-1)).toMatchObject({
      field: 'sprint',
      before: { id: one.id, name: 'Un' },
      after: { id: next.id, name: 'Suivant' },
    })
    const ends = await context.prisma.sprintIssueSnapshot.findMany({
      where: { sprintId: one.id, phase: 'end' },
      select: { done: true },
    })
    expect(ends.map((row) => row.done).sort()).toEqual([false, false, true])
    expect((await audits()).at(-1)).toBe('sprint.complete')
  })

  it("refuse une destination qui n'est ni le backlog ni un sprint planifié du projet, et ne clôt que l'actif", async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    const other = await seedTicketWorld(context, OTHER_SUFFIX, 'SPQ')
    await enableSprints(context, other)
    const foreign = await sprint(context, other, 'Etranger')
    await start(one.id)

    const planned = await complete(two.id)
    const toForeign = await complete(one.id, foreign.id)
    const toSelf = await complete(one.id, one.id)
    const closed = await complete(one.id)
    const twice = await complete(one.id)

    expect([planned.status, planned.body.reason]).toEqual([409, 'sprint_not_active'])
    expect([toForeign.status, toForeign.body.reason]).toEqual([409, 'invalid_destination'])
    expect([toSelf.status, toSelf.body.reason]).toEqual([409, 'invalid_destination'])
    expect(closed.status).toBe(200)
    expect([twice.status, twice.body.reason]).toEqual([409, 'sprint_not_active'])
  })

  it('un sprint clos est immuable : réglages, suppression, ajout et retrait sont refusés', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const a = await ticket(context, world, { title: 'A' })
    await addTo(one.id, a.number)
    await start(one.id)
    await finish(context, world, a.number)
    await complete(one.id)
    const free = await ticket(context, world, { title: 'Libre' })
    const base = await readTicket(context, world, a.number)

    const responses = await Promise.all([
      asLead('patch', `/${one.id}`, { name: 'Autre' }),
      asLead('delete', `/${one.id}`),
      addTo(one.id, free.number),
      asLead('post', `/${one.id}/issues/remove`, { issueIds: [a.id] }),
      send(context, world.admin, 'patch', `${world.base}/issues/${a.number}`, {
        version: base.version,
        sprintId: null,
      }),
      send(context, world.lead, 'patch', `${world.base}/issues/${free.number}`, {
        version: free.version,
        sprintId: one.id,
      }),
    ])

    expect(responses.map((response) => response.status)).toEqual([409, 409, 409, 409, 409, 409])
    expect(responses[0]?.body.reason).toBe('sprint_closed')
    expect(responses[1]?.body.reason).toBe('sprint_not_planned')
  })

  it('supprime un sprint planifié : ses tickets retournent au backlog avec une ligne d historique', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const a = await ticket(context, world, { title: 'A' })
    await addTo(one.id, a.number)

    const removed = await asLead('delete', `/${one.id}`)

    expect(removed.status).toBe(204)
    expect((await readTicket(context, world, a.number)).sprint).toBeNull()
    expect((await history(context, world, a.number)).at(-1)).toMatchObject({
      field: 'sprint',
      after: null,
    })
    expect((await audits()).at(-1)).toBe('sprint.delete')
  })

  it('règle un sprint planifié ou actif : dates cohérentes, pas de nouveau début une fois démarré', async () => {
    await seed()
    const one = await sprint(context, world, 'Un', { startDate: DAY_1, endDate: DAY_2 })

    const renamed = await asLead('patch', `/${one.id}`, { name: 'Renommé' })
    const backwards = await asLead('patch', `/${one.id}`, { endDate: DAY_1 })
    const empty = await asLead('patch', `/${one.id}`, {})
    await start(one.id)
    const moveStart = await asLead('patch', `/${one.id}`, { startDate: '2027-02-01' })
    const extend = await asLead('patch', `/${one.id}`, { endDate: '2027-03-20' })

    expect(renamed.body).toMatchObject({ name: 'Renommé', startDate: DAY_1 })
    expect([backwards.status, empty.status, moveStart.status]).toEqual([400, 400, 400])
    expect(extend.body.endDate).toBe('2027-03-20')
    expect(await audits()).toContain('sprint.update')
  })

  it("ordonne les sprints planifiés : la liste donne l'actif, les planifiés dans l'ordre, puis les clos", async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const two = await sprint(context, world, 'Deux')
    const three = await sprint(context, world, 'Trois')

    const wrong = await asLead('put', '/order', { ids: [one.id, two.id] })
    const reordered = await asLead('put', '/order', { ids: [three.id, one.id, two.id] })
    await start(one.id)
    const listed = await asLead('get', '')

    expect(wrong.status).toBe(400)
    expect(reordered.body.sprints.map((entry: { name: string }) => entry.name)).toEqual([
      'Trois',
      'Un',
      'Deux',
    ])
    expect(
      listed.body.sprints.map(
        (entry: { name: string; state: string }) => `${entry.name}:${entry.state}`,
      ),
    ).toEqual(['Un:active', 'Trois:planned', 'Deux:planned'])
  })

  it("refuse d'éteindre les sprints tant qu'un sprint est actif ou que des tickets sont dans un sprint planifié", async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const a = await ticket(context, world, { title: 'A' })
    await addTo(one.id, a.number)

    const planned = await asLead('put', '/enabled', { enabled: false })
    await start(one.id)
    const active = await asLead('put', '/enabled', { enabled: false })
    await complete(one.id)
    const off = await asLead('put', '/enabled', { enabled: false })

    expect([planned.status, planned.body.reason]).toEqual([409, 'sprints_in_use'])
    expect([active.status, active.body.reason]).toEqual([409, 'sprints_in_use'])
    expect([off.status, off.body]).toEqual([200, { enabled: false }])
    expect((await audits()).filter((action) => action === 'project.sprints_enabled')).toHaveLength(
      2,
    )
  })

  it('un sprint planifié ne démarre pas quand les sprints sont éteints', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    await asLead('put', '/enabled', { enabled: false })

    const refused = await start(one.id)

    expect([refused.status, refused.body.reason]).toEqual([409, 'sprints_disabled'])
  })

  it('le sprint se pose et se retire par la modification du ticket, avec sprint.manage et des sprints allumés', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const own = await ticket(context, world, { title: 'Le sien' })
    const mine = await send(context, world.member, 'post', `${world.base}/issues`, {
      typeId: world.types['Tâche'],
      title: 'Du membre',
    })
    const byMember = await send(
      context,
      world.member,
      'patch',
      `${world.base}/issues/${mine.body.number}`,
      {
        version: 1,
        sprintId: one.id,
      },
    )
    const byLead = await send(context, world.lead, 'patch', `${world.base}/issues/${own.number}`, {
      version: 1,
      sprintId: one.id,
    })
    const epic = await ticket(context, world, { title: 'Epic', typeId: world.types.Epic })
    const onEpic = await send(context, world.lead, 'patch', `${world.base}/issues/${epic.number}`, {
      version: 1,
      sprintId: one.id,
    })
    const created = await send(context, world.lead, 'post', `${world.base}/issues`, {
      typeId: world.types['Tâche'],
      title: 'Né dans le sprint',
      sprintId: one.id,
    })
    const createdByMember = await send(context, world.member, 'post', `${world.base}/issues`, {
      typeId: world.types['Tâche'],
      title: 'Refusé',
      sprintId: one.id,
    })
    const toEpicType = await send(
      context,
      world.admin,
      'patch',
      `${world.base}/issues/${own.number}`,
      {
        version: 2,
        typeId: world.types.Epic,
      },
    )

    expect(byMember.status).toBe(403)
    expect(byLead.body.sprint).toMatchObject({ id: one.id, state: 'planned' })
    expect([onEpic.status, onEpic.body.reason]).toEqual([409, 'epic_in_sprint'])
    expect(created.body.sprint).toMatchObject({ id: one.id })
    expect(createdByMember.status).toBe(403)
    expect([toEpicType.status, toEpicType.body.reason]).toEqual([409, 'epic_in_sprint'])
    expect((await history(context, world, created.body.number)).map((row) => row.field)).toContain(
      'sprint',
    )
  })

  it('les sprints éteints refusent un ticket dans un sprint, et un sprint inconnu est une requête invalide', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    await asLead('put', '/enabled', { enabled: false })
    const a = await ticket(context, world, { title: 'A' })

    const off = await send(context, world.lead, 'patch', `${world.base}/issues/${a.number}`, {
      version: 1,
      sprintId: one.id,
    })
    await asLead('put', '/enabled', { enabled: true })
    const unknown = await send(context, world.lead, 'patch', `${world.base}/issues/${a.number}`, {
      version: 1,
      sprintId: '00000000-0000-7000-8000-000000000009',
    })

    expect([off.status, off.body.reason]).toEqual([409, 'sprints_disabled'])
    expect(unknown.status).toBe(400)
  })

  it('le rapport d un sprint clos compare l engagé et le réalisé, les ajouts et les retraits', async () => {
    await seed()
    const one = await sprint(context, world, 'Un')
    const next = await sprint(context, world, 'Suivant')
    const kept = await ticket(context, world, { title: 'Gardé', points: 5 })
    const dropped = await ticket(context, world, { title: 'Sorti', points: 2 })
    const late = await ticket(context, world, { title: 'Tardif', points: 1 })
    await addTo(one.id, kept.number, dropped.number)
    await start(one.id)
    await asLead('post', `/${one.id}/issues/remove`, { issueIds: [dropped.id] })
    await addTo(one.id, late.number)
    await finish(context, world, kept.number)
    const early = await asLead('get', `/${one.id}/report`)
    await complete(one.id, next.id)

    const report = await asLead('get', `/${one.id}/report`)
    const missing = await asLead('get', '/00000000-0000-7000-8000-000000000009/report')

    expect([early.status, early.body.reason]).toEqual([409, 'sprint_not_closed'])
    expect(report.status).toBe(200)
    expect(report.body).toMatchObject({
      sprint: { id: one.id, state: 'closed' },
      committed: { issues: 2, points: 7 },
      completed: { issues: 1, points: 5 },
      carriedOver: { issues: 1, points: 1 },
      added: { issues: 1, points: 1 },
      removed: { issues: 1, points: 2 },
      beyond: 0,
    })
    expect(
      report.body.issues.map(
        (row: { key: string; committed: boolean; present: boolean; done: boolean }) => [
          row.key,
          row.committed,
          row.present,
          row.done,
        ],
      ),
    ).toEqual([
      ['SPR-1', true, true, true],
      ['SPR-2', true, false, false],
      ['SPR-3', false, true, false],
    ])
    expect(missing.status).toBe(404)
  })
})
