import { DEFAULT_HOME_LAYOUT } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { HomeBlocksRepo } from '../../src/home/home-blocks.repo.js'
import { RecentViewRepo, RECENTS_KEPT } from '../../src/home/recent-view.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, send } from '../support/people.js'
import { enableSprints, finish, sprint, ticket } from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@home.example.test'
const KEYS = ['HOM', 'HOQ']

type Assigned = { key: string; overdue: boolean; dueDate: string | null }

describe("page d'accueil", () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await purgeTickets(context, SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const home = (who = world.member) => send(context, who, 'get', '/api/home')
  const assign = (number: number, who = world.member) =>
    send(context, world.admin, 'patch', `${world.base}/issues/${number}`, {
      assigneeId: who.id,
      version: 1,
    })

  it('une personne sans rien à elle reçoit des blocs vides, sans erreur', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'HOM')
    const newcomer = await person(context, `new${SUFFIX}`)

    const response = await home(newcomer)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      since: null,
      assigned: { total: 0, issues: [] },
      notifications: { unread: 0, pageMentions: 0, items: [] },
      watched: { total: 0, issues: [] },
      sprints: [],
      pages: { edited: [], starred: [] },
      recents: [],
      layout: DEFAULT_HOME_LAYOUT,
      customised: false,
      due: null,
      filters: [],
    })
  })

  it("liste les tickets assignés non terminés, en retard d'abord, puis par échéance, sans ceux de la catégorie terminée", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'HOM')
    const none = await ticket(context, world, { title: 'Sans échéance' })
    const late = await ticket(context, world, { title: 'En retard', dueDate: '2020-01-01' })
    const soon = await ticket(context, world, { title: 'Bientôt', dueDate: '2099-01-01' })
    const finished = await ticket(context, world, { title: 'Fini', dueDate: '2020-01-01' })
    const later = await ticket(context, world, { title: 'Plus tard', dueDate: '2099-06-01' })
    for (const issue of [none, late, soon, finished, later]) {
      await assign(issue.number)
    }
    await finish(context, world, finished.number)

    const response = await home()

    expect(response.body.assigned.total).toBe(4)
    expect(
      (response.body.assigned.issues as Assigned[]).map((entry) => [entry.key, entry.overdue]),
    ).toEqual([
      [`HOM-${late.number}`, true],
      [`HOM-${soon.number}`, false],
      [`HOM-${later.number}`, false],
      [`HOM-${none.number}`, false],
    ])
  })

  it('résume les notifications non lues, les tickets suivis qui ont changé et les sprints actifs', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'HOM')
    await enableSprints(context, world)
    const assigned = await ticket(context, world, { title: 'Pour moi' })
    const watched = await ticket(context, world, { title: 'Suivi' })
    const mine = await ticket(context, world, { title: 'Modifié par moi' })
    const planned = await sprint(context, world, 'Sprint 7')
    const inSprint = await ticket(context, world, {
      title: 'Dans le sprint',
      points: 5,
      sprintId: planned.id,
    })
    await assign(assigned.number)
    for (const issue of [watched, mine]) {
      await send(context, world.member, 'post', `${world.base}/issues/${issue.number}/watchers`, {})
    }
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/start`, {
      startDate: '2027-03-01',
      endDate: '2027-03-15',
    })
    await finish(context, world, inSprint.number)
    await send(context, world.admin, 'patch', `${world.base}/issues/${watched.number}`, {
      title: 'Suivi, modifié',
      version: 1,
    })
    await send(context, world.member, 'patch', `${world.base}/issues/${mine.number}`, {
      title: 'Je le modifie moi-même',
      version: 1,
    })

    const response = await home()

    expect(response.body.notifications.unread).toBe(1)
    expect(response.body.notifications.items[0]).toMatchObject({ kind: 'assigned' })
    // Le ticket assigné est suivi par son responsable ; celui que la personne a modifiée elle-même n'y est pas.
    expect(response.body.watched.issues.map((entry: { key: string }) => entry.key)).toEqual([
      `HOM-${watched.number}`,
      `HOM-${assigned.number}`,
    ])
    expect(response.body.watched.issues[0]).toMatchObject({ field: 'title' })
    expect(response.body.sprints).toEqual([
      expect.objectContaining({
        name: 'Sprint 7',
        projectKey: 'HOM',
        totals: { issues: 1, points: 5, doneIssues: 1, donePoints: 5 },
      }),
    ])
  })

  it('la visite précédente borne « ce qui a changé » : une nouvelle visite après une pause repart de la précédente', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'HOM')
    const watched = await ticket(context, world, { title: 'Suivi' })
    await send(context, world.member, 'post', `${world.base}/issues/${watched.number}/watchers`, {})
    await send(context, world.admin, 'patch', `${world.base}/issues/${watched.number}`, {
      title: 'Un',
      version: 1,
    })

    const first = await home()
    const second = await home()
    await context.prisma.issueChange.updateMany({
      where: { issueId: watched.id, field: 'title' },
      data: { createdAt: new Date(Date.now() - 7_200_000) },
    })
    await context.prisma.homeVisit.update({
      where: { userId: world.member.id },
      data: { currentVisitAt: new Date(Date.now() - 3_600_000) },
    })
    const third = await home()
    const fourth = await home()

    expect(first.body.since).toBeNull()
    expect(first.body.watched.total).toBe(1)
    expect(second.body.since).toBeNull()
    // Après une pause, la visite précédente (il y a une heure) est postérieure au changement (il y a deux heures) : rien de neuf.
    expect(third.body.since).not.toBeNull()
    expect(third.body.watched.total).toBe(0)
    expect(fourth.body.since).toBe(third.body.since)
  })

  describe('consultations récentes', () => {
    const record = (who: typeof world.member, kind: string, id: string) =>
      send(context, who, 'post', '/api/recents', { kind, id })

    it('note une ouverture une fois par quelques minutes, du plus récent au plus ancien, bornée par personne', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HOM')
      const one = await ticket(context, world, { title: 'Un' })
      const two = await ticket(context, world, { title: 'Deux' })

      expect((await record(world.member, 'issue', one.id)).status).toBe(204)
      expect((await record(world.member, 'issue', two.id)).status).toBe(204)
      const stamped = await context.prisma.recentView.findMany({
        where: { userId: world.member.id },
      })
      await record(world.member, 'issue', one.id)
      const again = await context.prisma.recentView.findMany({ where: { userId: world.member.id } })
      await context.prisma.recentView.updateMany({
        where: { userId: world.member.id, targetId: one.id },
        data: { viewedAt: new Date(Date.now() - 600_000) },
      })
      await record(world.member, 'issue', one.id)
      const listed = await send(context, world.member, 'get', '/api/recents')

      expect(again.map((row) => row.viewedAt.getTime()).sort()).toEqual(
        stamped.map((row) => row.viewedAt.getTime()).sort(),
      )
      expect(listed.body.items.map((entry: { title: string }) => entry.title)).toEqual([
        'Un',
        'Deux',
      ])
      for (let i = 0; i < RECENTS_KEPT + 5; i += 1) {
        const extra = await ticket(context, world, { title: `Extra ${i}` })
        await record(world.member, 'issue', extra.id)
      }
      expect(await context.prisma.recentView.count({ where: { userId: world.member.id } })).toBe(
        RECENTS_KEPT,
      )
    })

    it('refuse une cible inconnue ou illisible sans dire laquelle, et une cible perdue disparaît de la liste sans erreur', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HOM')
      const one = await ticket(context, world, { title: 'Un' })
      await record(world.member, 'issue', one.id)

      const unreadable = await record(world.outsider, 'issue', one.id)
      const unknown = await record(world.member, 'issue', '00000000-0000-7000-8000-000000000009')
      const page = await record(world.member, 'page', '00000000-0000-7000-8000-000000000009')
      const bad = await record(world.member, 'epic', one.id)
      await context.prisma.roleBinding.deleteMany({
        where: { principalId: world.member.id, scopeId: world.projectId },
      })
      await context.app
        .get((await import('../../src/authz/authz.service.js')).AuthzService)
        .bumpVersion()
      const after = await send(context, world.member, 'get', '/api/recents')

      expect([unreadable.status, unknown.status, page.status, bad.status]).toEqual([
        404, 404, 404, 400,
      ])
      expect(unreadable.body).toEqual(unknown.body)
      expect(after.status).toBe(200)
      expect(after.body.items).toEqual([])
    })
  })

  it('lit les blocs avec le même nombre de requêtes quel que soit le nombre de projets et de tickets', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'HOM')
    const { client, count } = countingClient(context)
    const blocks = new HomeBlocksRepo(client)
    const recents = new RecentViewRepo(client)
    const readAll = async (projectIds: string[]): Promise<void> => {
      const scope = { projectIds, spaceIds: [] }
      await blocks.assigned(world.member.id, projectIds, '2026-12-01')
      await blocks.watched(world.member.id, projectIds, new Date(0))
      await blocks.activeSprints(projectIds)
      await blocks.editedPages(world.member.id, scope)
      await recents.list(world.member.id, projectIds, scope, 12)
    }
    await readAll([world.projectId])
    const small = count()
    const other = await seedTicketWorld(context, `x${SUFFIX}`, 'HOQ')
    for (let i = 0; i < 20; i += 1) {
      await assign((await ticket(context, world, { title: `T${i}` })).number)
    }

    const before = count()
    await readAll([world.projectId, other.projectId])

    expect(count() - before).toBe(small)
  })
})
