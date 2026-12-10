import { DEFAULT_HOME_LAYOUT, HOME_FILTER_BLOCKS_MAX } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { CustomValuesService } from '../../src/fields/custom-values.service.js'
import { SavedFilterRepo } from '../../src/filters/filter.repo.js'
import { HomeFiltersService } from '../../src/home/home-filters.service.js'
import { IssueRepo } from '../../src/issues/issue.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { finish, ticket } from '../support/planning.js'
import { countingClient } from '../support/query-count.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@home-layout.example.test'
const KEYS = ['HLA', 'HLB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

type Row = { key: string; overdue?: boolean }

const offset = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

const layoutWith = (...right: object[]) => ({
  v: 1,
  columns: [[{ type: 'assigned' }], [{ type: 'due' }, ...right]],
})

describe("disposition et blocs ajoutés de l'accueil", () => {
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

  const home = (who: Person = world.member) => send(context, who, 'get', '/api/home')
  const save = (who: Person, layout: object | null) =>
    send(context, who, 'put', '/api/home/layout', { layout })
  const assign = (number: number, who: Person = world.member) =>
    send(context, world.admin, 'patch', `${world.base}/issues/${number}`, {
      assigneeId: who.id,
      version: 1,
    })
  const filter = async (who: Person, body: Record<string, unknown>): Promise<string> => {
    const created = await send(context, who, 'post', '/api/filters', {
      name: 'Filtre',
      projectId: world.projectId,
      query: {},
      ...body,
    })
    expect(created.status).toBe(201)

    return created.body.id as string
  }

  describe('disposition', () => {
    it('enregistre, relit et rétablit la disposition, sans toucher celle des autres', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      const layout = { v: 1, columns: [[{ type: 'recents' }], [{ type: 'assigned' }]] }

      expect((await save(world.member, layout)).status).toBe(204)
      const mine = await home()
      const theirs = await home(world.otherMember)
      expect((await save(world.member, null)).status).toBe(204)
      const reset = await home()

      expect(mine.body).toMatchObject({ layout, customised: true })
      expect(theirs.body).toMatchObject({ layout: DEFAULT_HOME_LAYOUT, customised: false })
      expect(reset.body).toMatchObject({ layout: DEFAULT_HOME_LAYOUT, customised: false })
      const rows = await context.prisma.user.findMany({
        where: { id: { in: [world.member.id, world.otherMember.id] } },
        select: { homeLayout: true },
      })
      expect(rows.map((row) => row.homeLayout)).toEqual([null, null])
    })

    it('refuse un doublon, un type inconnu, trop de filtres, une charge démesurée ou un champ de trop', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      const filters = Array.from({ length: HOME_FILTER_BLOCKS_MAX + 1 }, (_, i) => ({
        type: 'filter',
        filterId: `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`,
      }))
      const bodies = [
        { v: 1, columns: [[{ type: 'due' }], [{ type: 'due' }]] },
        { v: 1, columns: [[{ type: 'weather' }], []] },
        { v: 1, columns: [filters, []] },
        { v: 1, columns: [Array.from({ length: 5000 }, () => ({ type: 'due' })), []] },
        { v: 2, columns: [[], []] },
        { v: 1, columns: [[], []], owner: world.otherMember.id },
      ]

      for (const body of bodies) {
        expect((await save(world.member, body)).status).toBe(400)
      }
      expect(
        (await send(context, world.member, 'put', '/api/home/layout', { userId: 'x' })).status,
      ).toBe(400)
      expect((await home()).body.customised).toBe(false)
    })

    it('lit sans erreur une disposition enregistrée qui porte un type inconnu ou un filtre disparu', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      await context.prisma.user.update({
        where: { id: world.member.id },
        data: {
          homeLayout: {
            v: 1,
            columns: [
              [{ type: 'weather' }, { type: 'assigned' }],
              [{ type: 'filter', filterId: UNKNOWN }],
            ],
          },
        },
      })

      const response = await home()

      expect(response.status).toBe(200)
      expect(response.body.layout).toEqual({ v: 1, columns: [[{ type: 'assigned' }], []] })
      expect(response.body.filters).toEqual([])
    })
  })

  describe('échéances', () => {
    it("sert les tickets assignés en retard ou dus d'ici sept jours, retards d'abord, sans ceux d'un projet illisible", async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      const other = await seedTicketWorld(context, `b${SUFFIX}`, 'HLB')
      const late = await ticket(context, world, { title: 'Retard', dueDate: offset(-3) })
      const soon = await ticket(context, world, { title: 'Bientôt', dueDate: offset(2) })
      const far = await ticket(context, world, { title: 'Loin', dueDate: offset(30) })
      const none = await ticket(context, world, { title: 'Sans date' })
      const done = await ticket(context, world, { title: 'Fini', dueDate: offset(-1) })
      const unassigned = await ticket(context, world, { title: 'Libre', dueDate: offset(1) })
      for (const issue of [late, soon, far, none, done]) {
        await assign(issue.number)
      }
      await finish(context, world, done.number)
      // Assigné à la personne dans un projet qu'elle ne lit pas : jamais servi.
      const hidden = await ticket(context, other, { title: 'Caché', dueDate: offset(1) })
      await context.prisma.issue.update({
        where: { id: hidden.id },
        data: { assigneeId: world.member.id },
      })
      await save(world.member, layoutWith())

      const response = await home()

      expect(response.body.due.total).toBe(2)
      expect(response.body.due.until).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect((response.body.due.issues as Row[]).map((row) => [row.key, row.overdue])).toEqual([
        [`HLA-${late.number}`, true],
        [`HLA-${soon.number}`, false],
      ])
      expect(JSON.stringify(response.body)).not.toContain(unassigned.id)
    })

    it('borne le bloc et garde le total', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      for (let i = 0; i < 10; i += 1) {
        await assign((await ticket(context, world, { title: `T${i}`, dueDate: offset(1) })).number)
      }
      await save(world.member, layoutWith())

      const response = await home()

      expect(response.body.due.total).toBe(10)
      expect(response.body.due.issues).toHaveLength(8)
    })
  })

  describe('filtres enregistrés', () => {
    it('sert pour un filtre le total et les premiers tickets de la liste du même filtre', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      for (let i = 0; i < 7; i += 1) {
        await ticket(context, world, { title: `Haut ${i}`, priority: 'high' })
      }
      await ticket(context, world, { title: 'Bas', priority: 'low' })
      const projectFilter = await filter(world.member, { query: { priority: ['high'] } })
      const acrossFilter = await filter(world.member, {
        projectId: null,
        query: { priority: ['high'], sort: 'updated', order: 'asc' },
      })
      await save(
        world.member,
        layoutWith(
          { type: 'filter', filterId: projectFilter },
          { type: 'filter', filterId: acrossFilter },
        ),
      )

      const response = await home()
      const projectList = await send(
        context,
        world.member,
        'get',
        `${world.base}/issues?priority=high&limit=5`,
      )
      const acrossList = await send(
        context,
        world.member,
        'get',
        '/api/issues?priority=high&sort=updated&order=asc&limit=5',
      )

      const block = (id: string) =>
        (response.body.filters as { id: string; total: number; issues: { id: string }[] }[]).find(
          (entry) => entry.id === id,
        )
      const ids = (rows: { id: string }[]) => rows.map((row) => row.id)
      expect(block(projectFilter)?.total).toBe(7)
      expect(ids(block(projectFilter)?.issues ?? [])).toEqual(ids(projectList.body.issues))
      expect(block(acrossFilter)?.total).toBe(7)
      expect(ids(block(acrossFilter)?.issues ?? [])).toEqual(ids(acrossList.body.issues))
    })

    it('évalue chaque bloc en deux requêtes après une seule lecture des filtres, six blocs au plus', async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      const ids: string[] = []
      for (let i = 0; i < 6; i += 1) {
        ids.push(await filter(world.member, { name: `F${i}`, query: { priority: ['high'] } }))
      }
      const { client, count } = countingClient(context)
      const service = new HomeFiltersService(
        new SavedFilterRepo(client),
        new IssueRepo(client),
        context.app.get(CustomValuesService),
      )
      const caller = { userId: world.member.id }

      const before = count()
      await service.evaluate(caller, [world.projectId], ids.slice(0, 1))
      const one = count() - before
      await service.evaluate(caller, [world.projectId], [...ids, ids[0] as string])
      const six = count() - before - one

      expect(one).toBe(3)
      expect(six).toBe(1 + 6 * 2)
    })

    it("ignore le filtre non partagé d'un autre, un filtre supprimé et celui d'un projet qu'on ne lit plus", async () => {
      world = await seedTicketWorld(context, SUFFIX, 'HLA')
      const theirs = await filter(world.otherMember, {})
      const shared = await filter(world.admin, { shared: true, name: 'Partagé' })
      const removed = await filter(world.member, {})
      await send(context, world.member, 'delete', `/api/filters/${removed}`)
      const refs = [theirs, shared, removed].map((filterId) => ({ type: 'filter', filterId }))
      await save(world.member, layoutWith(...refs))

      const before = await home()
      await context.prisma.roleBinding.deleteMany({
        where: { principalId: world.member.id, scopeId: world.projectId },
      })
      await context.app.get(AuthzService).bumpVersion()
      const after = await home()

      expect(before.body.filters.map((entry: { name: string }) => entry.name)).toEqual(['Partagé'])
      expect(before.body.layout.columns[1]).toEqual([
        { type: 'due' },
        { type: 'filter', filterId: shared },
      ])
      expect(after.body.filters).toEqual([])
      expect(after.body.layout.columns[1]).toEqual([{ type: 'due' }])
    })
  })
})
