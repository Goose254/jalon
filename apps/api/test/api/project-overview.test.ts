import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { addDays } from '../../src/reports/engine/days.js'
import { ProjectOverviewRepo } from '../../src/reports/overview.repo.js'
import type { ProjectOverview } from '../../src/reports/overview.types.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, send } from '../support/people.js'
import { ticket } from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@projoverview.example.test'
const OTHER_SUFFIX = '@projoverview-other.example.test'
const KEYS = ['POV', 'POW']

describe("tableau de bord de l'aperçu d'un projet", () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await purgeTickets(context, SUFFIX, KEYS)
    await purgeTickets(context, OTHER_SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await purgeTickets(context, OTHER_SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const read = async (who = world.viewer): Promise<ProjectOverview> => {
    const response = await send(context, who, 'get', `${world.base}/overview`)
    expect(response.status).toBe(200)

    return response.body as ProjectOverview
  }
  const update = (id: string, data: Record<string, unknown>) =>
    context.prisma.issue.update({ where: { id }, data })
  const day = (value: string): Date => new Date(`${value}T00:00:00.000Z`)

  it('compte les tickets par statut et par catégorie, sans les archivés ; sans sprints ni version', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const [a, b, c, d] = [
      await ticket(context, world, { title: 'A' }),
      await ticket(context, world, { title: 'B' }),
      await ticket(context, world, { title: 'C' }),
      await ticket(context, world, { title: 'D' }),
    ]
    await update(b.id, { statusId: world.statuses['En cours'] })
    await update(c.id, { statusId: world.statuses['Terminé'] })
    await update(d.id, { statusId: world.statuses['Terminé'], archivedAt: new Date() })
    void a

    const body = await read()

    expect(body.sprintsEnabled).toBe(false)
    expect(body.sprint).toBeNull()
    expect(body.version).toBeNull()
    expect(body.statuses.map((status) => [status.name, status.category, status.count])).toEqual([
      ['À faire', 'todo', 1],
      ['En cours', 'in_progress', 1],
      ['Examiner', 'in_progress', 0],
      ['Terminé', 'done', 1],
    ])
    expect(body.categories).toEqual({ todo: 1, in_progress: 1, done: 1 })
    expect(body.due).toEqual({ overdue: 0, soon: 0, issues: [] })
    expect(body.stalled).toEqual({
      days: 14,
      before: addDays(body.today, -14),
      count: 0,
      issues: [],
    })
    expect(body.workload).toEqual({ assignees: [], unassigned: 2, others: 0 })
  })

  it('échéances : retards puis proches, bornées à cinq, sans les terminés, les archivés ni les lointaines', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const { today } = await read()
    const dues = [-3, -1, 0, 2, 7, 8, -5, -2]
    const tickets = []
    for (const [index, offset] of dues.entries()) {
      const created = await ticket(context, world, { title: `Échéance ${index}` })
      await update(created.id, { dueDate: day(addDays(today, offset)) })
      tickets.push(created)
    }
    await update(tickets[6]?.id ?? '', { statusId: world.statuses['Terminé'] })
    await update(tickets[7]?.id ?? '', {
      statusId: world.statuses['Terminé'],
      archivedAt: new Date(),
    })

    const body = await read()

    expect(body.due.overdue).toBe(2)
    expect(body.due.soon).toBe(3)
    expect(body.due.issues.map((issue) => [issue.title, issue.overdue])).toEqual([
      ['Échéance 0', true],
      ['Échéance 1', true],
      ['Échéance 2', false],
      ['Échéance 3', false],
      ['Échéance 4', false],
    ])
    expect(body.due.issues[0]?.key).toBe(`POV-${tickets[0]?.number}`)
    expect(body.due.issues[0]?.dueDate).toBe(addDays(today, -3))
  })

  it('tickets stagnants : en cours sans changement avant le seuil, bornés à cinq, comptés en entier', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const { today } = await read()
    const before = addDays(today, -14)
    // Les instants de `updated_at` sont posés en SQL : Prisma les réécrit à chaque modification.
    const age = (id: string, instant: string) =>
      context.prisma
        .$executeRaw`UPDATE "issue" SET "updated_at" = ${instant}::timestamptz WHERE "id" = ${id}::uuid`
    const make = async (
      title: string,
      status: keyof TicketWorld['statuses'],
      instant: string,
      extra = {},
    ) => {
      const created = await ticket(context, world, { title })
      await update(created.id, { statusId: world.statuses[status], ...extra })
      await age(created.id, instant)

      return created
    }
    const old = `${addDays(today, -30)}T10:00:00.000Z`
    const cases = [
      await make('Plus récent', 'En cours', `${addDays(before, -1)}T23:59:59.000Z`),
      await make('Le plus ancien', 'Examiner', old, { assigneeId: world.member.id }),
      await make('Pile au seuil', 'En cours', `${before}T00:00:00.000Z`),
      await make('Récent', 'En cours', `${addDays(today, -2)}T10:00:00.000Z`),
      await make('À faire', 'À faire', old),
      await make('Terminé', 'Terminé', old),
      await make('Archivé', 'En cours', old, { archivedAt: new Date() }),
    ]
    for (let index = 0; index < 5; index += 1) {
      await make(`Ancien ${index}`, 'En cours', `${addDays(today, -20 - index)}T10:00:00.000Z`)
    }

    const body = await read()

    expect(body.stalled.before).toBe(before)
    expect(body.stalled.count).toBe(7)
    expect(body.stalled.issues).toHaveLength(5)
    expect(body.stalled.issues[0]).toMatchObject({
      title: 'Le plus ancien',
      key: `POV-${cases[1]?.number}`,
      updatedAt: old,
      status: { name: 'Examiner', category: 'in_progress' },
      assignee: 'member',
    })
    expect(body.stalled.issues[1]?.assignee).toBeNull()
    expect(body.stalled.issues.map((issue) => issue.title)).not.toContain('Pile au seuil')
    expect(body.stalled.issues.map((issue) => issue.title)).not.toContain('Archivé')
  })

  it('sprint actif : dates, jours restants, tickets et points terminés ; version la plus proche à livrer', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const { today } = await read()
    await context.prisma.project.update({
      where: { id: world.projectId },
      data: { sprintsEnabled: true },
    })
    const active = await context.prisma.sprint.create({
      data: {
        projectId: world.projectId,
        name: 'Sprint 4',
        state: 'active',
        startDate: day(addDays(today, -4)),
        endDate: day(addDays(today, 6)),
        startedAt: new Date(),
      },
    })
    await context.prisma.sprint.create({
      data: { projectId: world.projectId, name: 'Sprint 5', state: 'planned' },
    })
    const version = (name: string, releaseDate: string | null, state = 'unreleased' as const) =>
      context.prisma.version.create({
        data: {
          projectId: world.projectId,
          name,
          nameKey: name.toLowerCase(),
          state,
          releaseDate: releaseDate === null ? null : day(releaseDate),
        },
      })
    await version('Sans date', null)
    const near = await version('2.0', addDays(today, 20))
    await version('3.0', addDays(today, 40))
    await context.prisma.version.create({
      data: {
        projectId: world.projectId,
        name: '1.0',
        nameKey: '1.0',
        state: 'released',
        releaseDate: day(addDays(today, -10)),
      },
    })
    const [s1, s2, s3, s4] = [
      await ticket(context, world, { title: 'S1' }),
      await ticket(context, world, { title: 'S2' }),
      await ticket(context, world, { title: 'S3' }),
      await ticket(context, world, { title: 'S4' }),
    ]
    await update(s1.id, { sprintId: active.id, points: 3, fixVersionId: near.id })
    await update(s2.id, { sprintId: active.id, points: 5, statusId: world.statuses['Terminé'] })
    await update(s3.id, { sprintId: active.id, statusId: world.statuses['Terminé'] })
    await update(s4.id, {
      sprintId: active.id,
      points: 8,
      statusId: world.statuses['Terminé'],
      archivedAt: new Date(),
      fixVersionId: near.id,
    })

    const body = await read()

    expect(body.sprintsEnabled).toBe(true)
    expect(body.sprint).toEqual({
      id: active.id,
      name: 'Sprint 4',
      startDate: addDays(today, -4),
      endDate: addDays(today, 6),
      daysLeft: 6,
      totals: { issues: 3, points: 8, doneIssues: 2, donePoints: 5 },
    })
    expect(body.version).toEqual({
      id: near.id,
      name: '2.0',
      releaseDate: addDays(today, 20),
      totals: { issues: 1, points: 3, doneIssues: 0, donePoints: 0 },
    })

    await context.prisma.project.update({
      where: { id: world.projectId },
      data: { sprintsEnabled: false },
    })
    expect((await read()).sprint).toBeNull()
  })

  it('sans sprint actif, le sprint est nul ; sans version datée, la première à livrer', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    await context.prisma.project.update({
      where: { id: world.projectId },
      data: { sprintsEnabled: true },
    })
    await context.prisma.sprint.create({
      data: { projectId: world.projectId, name: 'Prévu', state: 'planned' },
    })
    await context.prisma.version.create({
      data: { projectId: world.projectId, name: 'Bêta', nameKey: 'bêta' },
    })

    const body = await read()

    expect(body.sprintsEnabled).toBe(true)
    expect(body.sprint).toBeNull()
    expect(body.version?.name).toBe('Bêta')
    expect(body.version?.releaseDate).toBeNull()
    expect(body.version?.totals).toEqual({ issues: 0, points: 0, doneIssues: 0, donePoints: 0 })
  })

  it('charge : les huit responsables les plus chargés avec leur avatar, la somme des autres et les non assignés', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const people = []
    for (let index = 0; index < 10; index += 1) {
      people.push(await person(context, `charge${String(index).padStart(2, '0')}${SUFFIX}`))
    }
    // Le compte n reçoit 10 - n tickets non terminés ; un ticket terminé et un archivé ne comptent pas.
    for (const [index, who] of people.entries()) {
      for (let count = 0; count < 10 - index; count += 1) {
        const created = await ticket(context, world, { title: `Charge ${index}-${count}` })
        await update(created.id, { assigneeId: who.id })
      }
    }
    const done = await ticket(context, world, { title: 'Terminé' })
    await update(done.id, { assigneeId: people[9]?.id, statusId: world.statuses['Terminé'] })
    const archived = await ticket(context, world, { title: 'Archivé' })
    await update(archived.id, { assigneeId: people[9]?.id, archivedAt: new Date() })
    await ticket(context, world, { title: 'Sans responsable' })

    const body = await read()

    expect(body.workload.assignees).toHaveLength(8)
    expect(body.workload.assignees.map((entry) => entry.count)).toEqual([10, 9, 8, 7, 6, 5, 4, 3])
    expect(body.workload.assignees[0]?.assignee).toEqual({
      id: people[0]?.id,
      displayName: 'charge00',
      kind: 'person',
      avatar: { kind: 'initials' },
    })
    expect(body.workload.others).toBe(2 + 1)
    expect(body.workload.unassigned).toBe(1)
  })

  it('se lit par tout lecteur du projet ; 404 pour un inconnu et pour l’administrateur d’un autre projet', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const other = await seedTicketWorld(context, OTHER_SUFFIX, 'POW')

    for (const who of [world.viewer, world.member, world.lead, world.admin]) {
      expect((await send(context, who, 'get', `${world.base}/overview`)).status).toBe(200)
    }
    expect((await send(context, world.outsider, 'get', `${world.base}/overview`)).status).toBe(404)
    expect((await send(context, other.admin, 'get', `${world.base}/overview`)).status).toBe(404)
  })

  it('un nombre fixe de requêtes, quel que soit le nombre de tickets', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'POV')
    const { today } = await read()
    const statuses = Object.values(world.statuses)
    await context.prisma.issue.createMany({
      data: Array.from({ length: 300 }, (_, index) => ({
        projectId: world.projectId,
        number: 1000 + index,
        typeId: world.types['Tâche'],
        statusId: statuses[index % statuses.length] ?? world.statuses['À faire'],
        title: `Volume ${index}`,
        rank: `r${String(index).padStart(4, '0')}`,
        assigneeId: index % 3 === 0 ? world.member.id : null,
        dueDate: index % 5 === 0 ? day(addDays(today, (index % 11) - 5)) : null,
      })),
    })
    const counting = countingClient(context)
    const repo = new ProjectOverviewRepo(counting.client)

    const started = Date.now()
    const body = await repo.read(world.projectId, today)
    const elapsed = Date.now() - started

    expect(body.statuses.reduce((sum, status) => sum + status.count, 0)).toBe(300)
    expect(body.due.issues.length).toBeLessThanOrEqual(5)
    expect(counting.count()).toBe(6)
    expect(elapsed).toBeLessThan(2000)
  })
})
