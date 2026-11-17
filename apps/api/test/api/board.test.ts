import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { BoardRepo } from '../../src/planning/board/board.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import {
  DAY_1,
  DAY_2,
  enableSprints,
  finish,
  readTicket,
  sprint,
  ticket,
} from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@board.example.test'
const KEYS = ['BRD']

type Column = {
  status: { name: string }
  issues: { number: number }[]
  total: number
  points: number
  beyond: number
}

describe('planification : tableau', () => {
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

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'BRD')
  }
  const board = async (query = '', who = world.viewer) =>
    send(context, who, 'get', `${world.base}/board${query === '' ? '' : `?${query}`}`)
  const column = (body: { columns: Column[] }, name: string): Column =>
    body.columns.find((entry) => entry.status.name === name) as Column
  const numbers = (entry: Column): number[] => entry.issues.map((issue) => issue.number)

  it("les colonnes sont les statuts dans l'ordre du workflow, les cartes dans l'ordre du rang, sans les epics", async () => {
    await seed()
    const a = await ticket(context, world, { title: 'A', points: 2 })
    const b = await ticket(context, world, { title: 'B', points: 1.5 })
    await ticket(context, world, { title: 'Epic', typeId: world.types.Epic })
    await finish(context, world, b.number)
    await send(context, world.lead, 'post', `${world.base}/issues/rank`, {
      issueId: a.id,
      version: 1,
      at: 'bottom',
    })

    const response = await board()

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ sprintsEnabled: false, sprint: null })
    expect(response.body.columns.map((entry: Column) => entry.status.name)).toEqual([
      'À faire',
      'En cours',
      'Examiner',
      'Terminé',
    ])
    expect(numbers(column(response.body, 'À faire'))).toEqual([a.number])
    expect(column(response.body, 'Terminé')).toMatchObject({ total: 1, points: 1.5, beyond: 0 })
    expect(column(response.body, 'En cours')).toMatchObject({
      issues: [],
      total: 0,
      points: 0,
      beyond: 0,
    })
  })

  it('filtre par responsable, epic, type, étiquette et texte', async () => {
    await seed()
    const epic = await ticket(context, world, { title: 'Epic', typeId: world.types.Epic })
    const mine = await ticket(context, world, {
      title: 'Alpha mine',
      assigneeId: world.member.id,
      labels: ['front'],
    })
    const child = await ticket(context, world, {
      title: 'Beta enfant',
      parentId: epic.id,
      typeId: world.types.Bug,
      labels: ['Front', 'api'],
    })
    const free = await ticket(context, world, { title: 'Gamma libre' })
    const todo = async (query: string): Promise<number[]> =>
      numbers(column((await board(query)).body, 'À faire'))

    expect(await todo(`assignee=${world.member.id}`)).toEqual([mine.number])
    expect(await todo('assignee=none')).toEqual([child.number, free.number])
    expect(await todo(`assignee=me`)).toEqual([])
    expect(numbers(column((await board('assignee=me', world.member)).body, 'À faire'))).toEqual([
      mine.number,
    ])
    expect(await todo(`epic=${epic.id}`)).toEqual([child.number])
    expect(await todo('epic=none')).toEqual([mine.number, free.number])
    expect(await todo(`type=${world.types.Bug}`)).toEqual([child.number])
    expect(await todo('label=front')).toEqual([mine.number, child.number])
    expect(await todo('label=front&label=api')).toEqual([child.number])
    expect(await todo('q=GAMMA')).toEqual([free.number])
    expect((await board('assignee=pas-un-compte')).status).toBe(400)
    expect((await board('inconnu=1')).status).toBe(400)
  })

  it('borne chaque colonne à 200 cartes et compte le reste', async () => {
    await seed()
    const type = await context.prisma.issueType.findFirstOrThrow({
      where: { projectId: world.projectId, isEpic: false },
    })
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId, name: 'À faire' },
    })
    await context.prisma.issue.createMany({
      data: Array.from({ length: 205 }, (_, index) => ({
        projectId: world.projectId,
        number: index + 1,
        typeId: type.id,
        statusId: status.id,
        title: `Carte ${index + 1}`,
        rank: `c${String(index).padStart(3, '0')}`,
        points: 1,
      })),
    })

    const response = await board()

    expect(column(response.body, 'À faire')).toMatchObject({ total: 205, points: 205, beyond: 5 })
    expect(column(response.body, 'À faire').issues).toHaveLength(200)
  })

  it('avec les sprints, le tableau montre le sprint actif : vide sans sprint actif', async () => {
    await seed()
    await enableSprints(context, world)
    const one = await sprint(context, world, 'Un')
    const inside = await ticket(context, world, { title: 'Dedans', sprintId: one.id })
    await ticket(context, world, { title: 'Dehors' })

    const idle = await board()
    await send(context, world.lead, 'post', `${world.base}/sprints/${one.id}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })
    const running = await board()

    expect(idle.body).toMatchObject({ sprintsEnabled: true, sprint: null })
    expect(idle.body.columns.every((entry: Column) => entry.total === 0)).toBe(true)
    expect(running.body.sprint).toMatchObject({ id: one.id, state: 'active' })
    expect(numbers(column(running.body, 'À faire'))).toEqual([inside.number])
  })

  it('lit le tableau avec le même nombre de requêtes quel que soit le nombre de tickets', async () => {
    await seed()
    const { client, count } = countingClient(context)
    const repo = new BoardRepo(client)
    for (let i = 0; i < 3; i += 1) {
      await ticket(context, world, { title: `P${i}` })
    }
    await repo.read(world.projectId, world.member.id, {})
    const small = count()
    for (let i = 0; i < 25; i += 1) {
      const created = await ticket(context, world, { title: `G${i}`, labels: ['x'] })
      if (i % 3 === 0) {
        await finish(context, world, created.number)
      }
    }

    const before = count()
    const view = await repo.read(world.projectId, world.member.id, {})

    expect(view.columns.reduce((sum, entry) => sum + entry.issues.length, 0)).toBe(28)
    expect(count() - before).toBe(small)
  })

  describe('déplacer une carte', () => {
    const move = (body: object, who = world.member) =>
      send(context, who, 'post', `${world.base}/board/move`, body)
    const roleId = async (slug: string): Promise<string> =>
      (await context.prisma.role.findUniqueOrThrow({ where: { slug } })).id
    /** Remplace tous les passages par ceux de `moves` : de, vers, rôle qui l'ouvre (`null` pour tout porteur). */
    const workflow = async (moves: [string | null, string, string | null][]): Promise<void> => {
      const current = (await send(context, world.admin, 'get', `${world.base}/workflow`)).body
      for (const transition of current.transitions) {
        await send(
          context,
          world.admin,
          'delete',
          `${world.base}/workflow/transitions/${transition.id}`,
        )
      }
      for (const [from, to, slug] of moves) {
        await send(context, world.admin, 'post', `${world.base}/workflow/transitions`, {
          name: 'Passage',
          fromStatusId: from,
          toStatusId: to,
          roleIds: slug === null ? [] : [await roleId(slug)],
        })
      }
    }

    it("change de colonne comme une transition : statut, historique, rang et notification d'un observateur", async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })
      const b = await ticket(context, world, { title: 'B' })
      const c = await ticket(context, world, { title: 'C' })
      await send(context, world.member, 'post', `${world.base}/issues/${a.number}/watchers`, {})
      await send(
        context,
        world.otherMember,
        'post',
        `${world.base}/issues/${a.number}/watchers`,
        {},
      )
      await move(
        { issueId: b.id, version: 1, statusId: world.statuses['En cours'], at: 'top' },
        world.admin,
      )
      await move(
        { issueId: c.id, version: 1, statusId: world.statuses['En cours'], at: 'bottom' },
        world.admin,
      )

      const moved = await move({
        issueId: a.id,
        version: 1,
        statusId: world.statuses['En cours'],
        after: b.id,
      })

      expect(moved.status).toBe(200)
      expect(moved.body).toMatchObject({ version: 2, status: { id: world.statuses['En cours'] } })
      const columns = (await board()).body
      expect(numbers(column(columns, 'En cours'))).toEqual([b.number, a.number, c.number])
      const history = (
        await send(context, world.member, 'get', `${world.base}/issues/${a.number}/history`)
      ).body.changes
      expect(history.at(-1)).toMatchObject({
        field: 'status',
        before: { id: world.statuses['À faire'], name: 'À faire' },
        after: { id: world.statuses['En cours'], name: 'En cours' },
        actor: { id: world.member.id },
      })
      const notified = await context.prisma.notification.findMany({
        where: { issueId: a.id, kind: 'status_changed' },
        select: { recipientId: true },
      })
      // Le déclarant et l'autre observateur sont prévenus ; celui qui déplace la carte ne l'est pas.
      expect(notified.map((row) => row.recipientId).sort()).toEqual(
        [world.admin.id, world.otherMember.id].sort(),
      )
    })

    it("403 quand aucun passage n'est ouvert à l'appelant, 409 quand aucun n'existe, et rien ne change", async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })
      await workflow([[world.statuses['À faire'], world.statuses['En cours'], 'project-lead']])

      const forbidden = await move({
        issueId: a.id,
        version: 1,
        statusId: world.statuses['En cours'],
      })
      const none = await move({ issueId: a.id, version: 1, statusId: world.statuses['Terminé'] })
      const allowed = await move(
        { issueId: a.id, version: 1, statusId: world.statuses['En cours'] },
        world.lead,
      )

      expect(forbidden.status).toBe(403)
      expect([none.status, none.body.reason]).toEqual([409, 'transition_not_allowed'])
      expect(allowed.status).toBe(200)
    })

    it('une transition depuis "tout statut" suffit, et une transition qui ne part pas du statut courant ne compte pas', async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })
      await workflow([[world.statuses['En cours'], world.statuses['Terminé'], null]])

      const wrongOrigin = await move({
        issueId: a.id,
        version: 1,
        statusId: world.statuses['Terminé'],
      })
      await workflow([[null, world.statuses['Terminé'], null]])
      const fromAny = await move({ issueId: a.id, version: 1, statusId: world.statuses['Terminé'] })

      expect([wrongOrigin.status, wrongOrigin.body.reason]).toEqual([409, 'transition_not_allowed'])
      expect(fromAny.status).toBe(200)
    })

    it('un classement dans la même colonne demande issue.edit.any', async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })
      const b = await ticket(context, world, { title: 'B' })

      const member = await move({
        issueId: b.id,
        version: 1,
        statusId: world.statuses['À faire'],
        before: a.id,
      })
      const lead = await move(
        { issueId: b.id, version: 1, statusId: world.statuses['À faire'], before: a.id },
        world.lead,
      )

      expect(member.status).toBe(403)
      expect(lead.status).toBe(200)
      expect(numbers(column((await board()).body, 'À faire'))).toEqual([b.number, a.number])
      expect((await readTicket(context, world, b.number)).status.name).toBe('À faire')
    })

    it('une version périmée répond 409 stale avec le ticket courant ; un statut ou un ticket inconnu, ou un corps faux', async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })
      const unknown = '00000000-0000-7000-8000-000000000009'
      await send(context, world.admin, 'patch', `${world.base}/issues/${a.number}`, {
        version: 1,
        title: 'Changé',
      })

      const stale = await move({ issueId: a.id, version: 1, statusId: world.statuses['En cours'] })
      const noStatus = await move({ issueId: a.id, version: 2, statusId: unknown })
      const noIssue = await move({
        issueId: unknown,
        version: 1,
        statusId: world.statuses['En cours'],
      })
      const two = await move({
        issueId: a.id,
        version: 2,
        statusId: world.statuses['En cours'],
        at: 'top',
        before: a.id,
      })
      const self = await move({
        issueId: a.id,
        version: 2,
        statusId: world.statuses['En cours'],
        before: a.id,
      })

      expect([stale.status, stale.body.reason]).toEqual([409, 'stale'])
      expect(stale.body.current).toMatchObject({ id: a.id, version: 2, title: 'Changé' })
      expect([noStatus.status, noIssue.status, two.status, self.status]).toEqual([
        400, 404, 400, 400,
      ])
      expect((await readTicket(context, world, a.number)).status.name).toBe('À faire')
    })

    it('un lecteur sans issue.transition ne déplace rien', async () => {
      await seed()
      const a = await ticket(context, world, { title: 'A' })

      const response = await move(
        { issueId: a.id, version: 1, statusId: world.statuses['En cours'] },
        world.viewer,
      )

      expect(response.status).toBe(403)
    })
  })
})
