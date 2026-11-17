import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@filters.example.test'
const KEYS = ['FLA', 'FLB']

type Page = { issues: { key: string; title: string }[]; nextCursor: string | null }

describe('liste des tickets : filtres, tris et liste sur tous les projets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let other: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'FLA')
  }
  const list = async (who: Person, query = '', base = world.base): Promise<Page> =>
    (await send(context, who, 'get', `${base}/issues${query}`)).body as Page
  const titles = async (who: Person, query = '', base = world.base): Promise<string[]> =>
    (await list(who, query, base)).issues.map((issue) => issue.title).sort()
  /** Parcourt toutes les pages de 2 et rend les titres dans l'ordre servi. */
  const walk = async (query: string, base = world.base, who = world.viewer): Promise<string[]> => {
    const seen: string[] = []
    let cursor: string | null = null
    do {
      const page: Page = await list(
        who,
        `${query}&limit=2${cursor === null ? '' : `&cursor=${cursor}`}`,
        base,
      )
      seen.push(...page.issues.map((issue) => issue.title))
      cursor = page.nextCursor
    } while (cursor !== null)

    return seen
  }

  describe('filtres de la liste du projet', () => {
    it('accepte plusieurs valeurs de statut, de type et de priorité', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'a', priority: 'low' })
      await createIssue(context, world, world.member, { title: 'b', priority: 'high' })
      await createIssue(context, world, world.member, {
        title: 'c',
        priority: 'highest',
        typeId: world.types.Bug,
      })
      await context.prisma.issue.updateMany({
        where: { title: 'b' },
        data: { statusId: world.statuses['En cours'] },
      })

      expect(await titles(world.viewer, `?priority=low&priority=high`)).toEqual(['a', 'b'])
      expect(
        await titles(
          world.viewer,
          `?status=${world.statuses['En cours']}&status=${world.statuses['À faire']}`,
        ),
      ).toEqual(['a', 'b', 'c'])
      expect(
        await titles(world.viewer, `?type=${world.types.Bug}&type=${world.types.Story}`),
      ).toEqual(['c'])
      expect(await titles(world.viewer, '?category=in_progress')).toEqual(['b'])
      expect(await titles(world.viewer, '?category=in_progress&category=todo')).toEqual([
        'a',
        'b',
        'c',
      ])
    })

    it('filtre par responsable (none, me, plusieurs) et déclarant (me)', async () => {
      await seed()
      await createIssue(context, world, world.lead, { title: 'mien', assigneeId: world.member.id })
      await createIssue(context, world, world.lead, {
        title: 'autre',
        assigneeId: world.otherMember.id,
      })
      await createIssue(context, world, world.member, { title: 'libre' })

      expect(await titles(world.member, '?assignee=me')).toEqual(['mien'])
      expect(await titles(world.member, '?assignee=none')).toEqual(['libre'])
      expect(await titles(world.member, `?assignee=none&assignee=${world.otherMember.id}`)).toEqual(
        ['autre', 'libre'],
      )
      expect(await titles(world.member, '?assignee=me&assignee=none')).toEqual(['libre', 'mien'])
      expect(await titles(world.member, '?reporter=me')).toEqual(['libre'])
      expect(await titles(world.member, `?reporter=${world.lead.id}`)).toEqual(['autre', 'mien'])
    })

    it('exige toutes les étiquettes données, sans tenir compte de la casse', async () => {
      await seed()
      await createIssue(context, world, world.member, {
        title: 'deux',
        labels: ['Urgent', 'Front'],
      })
      await createIssue(context, world, world.member, { title: 'une', labels: ['urgent'] })
      await createIssue(context, world, world.member, { title: 'aucune' })

      expect(await titles(world.viewer, '?label=urgent')).toEqual(['deux', 'une'])
      expect(await titles(world.viewer, '?label=URGENT&label=front')).toEqual(['deux'])
      expect(await titles(world.viewer, '?label=absente')).toEqual([])
    })

    it("filtre par parent (l'identifiant d'un epic, ou none)", async () => {
      await seed()
      const epic = await createIssue(context, world, world.member, {
        title: 'epic',
        typeId: world.types.Epic,
      })
      await createIssue(context, world, world.member, { title: 'enfant', parentId: epic.body.id })
      await createIssue(context, world, world.member, { title: 'seul' })

      expect(await titles(world.viewer, `?parent=${epic.body.id}`)).toEqual(['enfant'])
      expect(await titles(world.viewer, '?parent=none')).toEqual(['epic', 'seul'])
    })

    it('filtre par échéance (bornes comprises), par date de mise à jour et par suivi', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'tôt', dueDate: '2027-01-10' })
      await createIssue(context, world, world.member, { title: 'milieu', dueDate: '2027-02-10' })
      await createIssue(context, world, world.member, { title: 'tard', dueDate: '2027-03-10' })
      await createIssue(context, world, world.member, { title: 'sans' })

      expect(await titles(world.viewer, '?dueBefore=2027-02-10')).toEqual(['milieu', 'tôt'])
      expect(await titles(world.viewer, '?dueAfter=2027-02-10')).toEqual(['milieu', 'tard'])
      expect(await titles(world.viewer, '?dueAfter=2027-02-01&dueBefore=2027-02-28')).toEqual([
        'milieu',
      ])
      expect(await titles(world.viewer, '?updatedAfter=2999-01-01')).toEqual([])
      expect(await titles(world.viewer, '?updatedAfter=2000-01-01T00:00:00Z')).toHaveLength(4)
      expect(await titles(world.otherMember, '?watching=true')).toEqual([])
      await send(context, world.otherMember, 'post', `${world.base}/issues/2/watchers`, {})
      expect(await titles(world.otherMember, '?watching=true')).toEqual(['milieu'])
      expect(await titles(world.otherMember, '?watching=false')).toHaveLength(4)
    })

    it('cherche dans le titre et accepte les champs personnalisés avec les autres filtres', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Facture client', priority: 'high' })
      await createIssue(context, world, world.member, { title: 'Facture interne', priority: 'low' })
      const field = await send(context, world.admin, 'post', `${world.base}/fields`, {
        name: 'Zone',
        kind: 'text',
      })
      await send(context, world.admin, 'patch', `${world.base}/issues/1`, {
        version: 1,
        custom: { [field.body.key as string]: 'nord' },
      })

      expect(await titles(world.viewer, '?q=facture&priority=high')).toEqual(['Facture client'])
      expect(await titles(world.viewer, `?q=facture&cf.${field.body.key}=nord`)).toEqual([
        'Facture client',
      ])
    })

    it('refuse un filtre inconnu, une valeur invalide ou répétée à tort, et un curseur étranger (400)', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'a' })
      await createIssue(context, world, world.member, { title: 'b' })
      const page = await list(world.viewer, '?limit=1&sort=updated')
      const bad = [
        '?inconnu=1',
        '?status=pas-un-id',
        '?priority=urgentissime',
        '?category=terminee',
        '?assignee=moi',
        '?reporter=none',
        '?parent=pas-un-id',
        '?dueBefore=demain',
        '?updatedAfter=hier',
        '?watching=oui',
        '?sort=titre',
        '?order=haut',
        '?q=a&q=b',
        '?q=',
        `?project=${world.projectId}`,
        '?cf.absent=1',
        `?limit=2&sort=number&cursor=${page.nextCursor}`,
        `?sort=updated&order=asc&cursor=${page.nextCursor}`,
        '?status[a]=b',
      ]

      for (const query of bad) {
        const response = await send(context, world.viewer, 'get', `${world.base}/issues${query}`)
        expect(response.status, query).toBe(400)
      }
      expect(page.nextCursor).not.toBeNull()
    })

    it('plafonne le nombre de valeurs par filtre', async () => {
      await seed()
      const many = Array.from({ length: 51 }, () => `status=${world.statuses['À faire']}`).join('&')

      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues?${many}`)).status,
      ).toBe(400)
    })
  })

  describe('tris et curseurs', () => {
    const seedSorting = async (): Promise<void> => {
      await seed()
      const specs: [string, string, string | undefined][] = [
        ['t1', 'low', '2027-05-01'],
        ['t2', 'high', undefined],
        ['t3', 'high', '2027-04-01'],
        ['t4', 'lowest', '2027-04-01'],
        ['t5', 'medium', undefined],
      ]
      for (const [title, priority, dueDate] of specs) {
        await createIssue(context, world, world.member, {
          title,
          priority,
          ...(dueDate === undefined ? {} : { dueDate }),
        })
      }
    }

    it('trie par numéro, du plus récent au plus ancien par défaut, et dans le sens demandé', async () => {
      await seedSorting()

      expect(await walk('?')).toEqual(['t5', 't4', 't3', 't2', 't1'])
      expect(await walk('?sort=number&order=asc')).toEqual(['t1', 't2', 't3', 't4', 't5'])
    })

    it('trie par création et par mise à jour, avec un curseur stable', async () => {
      await seedSorting()
      await send(context, world.member, 'patch', `${world.base}/issues/1`, {
        version: 1,
        title: 't1 bis',
      })

      expect(await walk('?sort=created&order=asc')).toEqual(['t1 bis', 't2', 't3', 't4', 't5'])
      expect(await walk('?sort=updated')).toEqual(['t1 bis', 't5', 't4', 't3', 't2'])
      expect(await walk('?sort=updated&order=asc')).toEqual(['t2', 't3', 't4', 't5', 't1 bis'])
    })

    it('trie par priorité sans perdre ni répéter les ex aequo', async () => {
      await seedSorting()

      const desc = await walk('?sort=priority&order=desc')
      const asc = await walk('?sort=priority&order=asc')

      expect(desc.slice(0, 2).sort()).toEqual(['t2', 't3'])
      expect(desc.slice(2)).toEqual(['t5', 't1', 't4'])
      expect(asc.slice(0, 3)).toEqual(['t4', 't1', 't5'])
      expect(asc.slice(3).sort()).toEqual(['t2', 't3'])
      expect(new Set(desc).size).toBe(5)
    })

    it('trie par échéance, les tickets sans échéance en dernier dans les deux sens', async () => {
      await seedSorting()

      const asc = await walk('?sort=dueDate&order=asc')
      const desc = await walk('?sort=dueDate&order=desc')

      expect(asc.slice(0, 3)).toEqual(expect.arrayContaining(['t3', 't4', 't1']))
      expect(asc[2]).toBe('t1')
      expect(asc.slice(3).sort()).toEqual(['t2', 't5'])
      expect(desc[0]).toBe('t1')
      expect(desc.slice(1, 3).sort()).toEqual(['t3', 't4'])
      expect(desc.slice(3).sort()).toEqual(['t2', 't5'])
    })

    it('sert au plus 100 tickets par page', async () => {
      await seed()
      const page = await send(context, world.viewer, 'get', `${world.base}/issues?limit=100`)

      expect(page.status).toBe(200)
      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues?limit=0`)).status,
      ).toBe(400)
    })
  })

  describe('liste sur tous les projets lisibles', () => {
    const seedBoth = async (): Promise<Person> => {
      await seed()
      other = await seedTicketWorld(context, `2${SUFFIX}`, 'FLB')
      const both = await person(context, `both${SUFFIX}`)
      await grantRole(
        context.prisma,
        { type: 'user', id: both.id },
        'project-member',
        world.projectId,
      )
      await grantRole(
        context.prisma,
        { type: 'user', id: both.id },
        'project-member',
        other.projectId,
      )

      return both
    }

    it('rassemble les tickets des projets lisibles, filtre par projet et pour « mes tickets »', async () => {
      const both = await seedBoth()
      await createIssue(context, world, both, { title: 'ici', assigneeId: both.id })
      await createIssue(context, other, both, { title: 'là-bas', assigneeId: both.id })
      await createIssue(context, other, other.member, { title: 'autre' })

      const all = await send(context, both, 'get', '/api/issues')
      const mine = await send(context, both, 'get', '/api/issues?assignee=me&sort=updated')
      const one = await send(
        context,
        both,
        'get',
        `/api/issues?project=${other.projectId}&project=${world.projectId}`,
      )
      const filtered = await send(context, both, 'get', `/api/issues?project=${other.projectId}`)

      expect((all.body as Page).issues.map((issue) => issue.key).sort()).toEqual([
        'FLA-1',
        'FLB-1',
        'FLB-2',
      ])
      expect((mine.body as Page).issues.map((issue) => issue.title)).toEqual(['là-bas', 'ici'])
      expect((one.body as Page).issues).toHaveLength(3)
      expect((filtered.body as Page).issues.map((issue) => issue.key).sort()).toEqual([
        'FLB-1',
        'FLB-2',
      ])
    })

    it("n'ajoute jamais un projet illisible, qu'il soit demandé ou non, ni quand l'accès est perdu", async () => {
      const both = await seedBoth()
      await createIssue(context, other, other.member, { title: 'secret-b' })
      await createIssue(context, world, both, { title: 'visible' })

      const asked = await send(context, both, 'get', `/api/issues?project=${other.projectId}`)
      expect((asked.body as Page).issues.map((issue) => issue.title).sort()).toEqual(['secret-b'])

      await context.prisma.roleBinding.deleteMany({
        where: { principalId: both.id, scopeId: other.projectId },
      })
      await context.app.get(AuthzService).bumpVersion()

      const after = await send(context, both, 'get', '/api/issues')
      const afterAsked = await send(context, both, 'get', `/api/issues?project=${other.projectId}`)
      const unknown = await send(
        context,
        both,
        'get',
        '/api/issues?project=00000000-0000-7000-8000-000000000009',
      )
      expect((after.body as Page).issues.map((issue) => issue.title)).toEqual(['visible'])
      expect(afterAsked.status).toBe(200)
      expect(afterAsked.body).toEqual(unknown.body)
      expect(JSON.stringify([after.body, afterAsked.body])).not.toContain('secret-b')
    })

    it('un compte sans projet reçoit une liste vide, et la pagination suit le tri', async () => {
      const both = await seedBoth()
      for (const title of ['x1', 'x2', 'x3']) {
        await createIssue(context, world, both, { title })
      }
      await createIssue(context, other, both, { title: 'x4' })
      const lonely = await person(context, `lonely${SUFFIX}`)

      expect((await send(context, lonely, 'get', '/api/issues')).body).toEqual({
        issues: [],
        nextCursor: null,
      })
      const seen: string[] = []
      let cursor: string | null = null
      do {
        const page: Page = (
          await send(
            context,
            both,
            'get',
            `/api/issues?sort=created&limit=3${cursor === null ? '' : `&cursor=${cursor}`}`,
          )
        ).body
        seen.push(...page.issues.map((issue) => issue.title))
        cursor = page.nextCursor
      } while (cursor !== null)
      expect(seen).toEqual(['x4', 'x3', 'x2', 'x1'])
    })

    it('refuse les champs personnalisés et les filtres inconnus (400)', async () => {
      const both = await seedBoth()

      for (const query of ['?cf.cle=1', '?inconnu=1', '?project=pas-un-id', '?status=pas-un-id']) {
        expect((await send(context, both, 'get', `/api/issues${query}`)).status, query).toBe(400)
      }
    })
  })
})
