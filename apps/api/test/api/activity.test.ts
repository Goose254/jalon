import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { newPage, restrict, user } from '../support/documents.js'
import { send, withInstanceRole } from '../support/people.js'
import { enableSprints, finish, sprint, ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@activity.example.test'
const KEYS = ['ACT', 'ACB']

type Event = {
  id: string
  kind: string
  at: string
  actor: { id: string } | null
  issue: { key: string } | null
  page: { title: string } | null
  detail: { from: string | null; to: string | null; name: string | null; excerpt: string | null }
}

describe("flux d'activité", () => {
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

  const feed = (query = '', who = world?.viewer) =>
    send(context, who as NonNullable<typeof who>, 'get', `${world.base}/activity${query}`)
  const kinds = (events: Event[]): string[] => events.map((event) => event.kind)
  const knowledgeBase = async (): Promise<string> =>
    (await context.prisma.space.findFirstOrThrow({ where: { projectId: world.projectId } })).id

  const run = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'ACT')
    await enableSprints(context, world)
    const created = await ticket(context, world, { title: 'Premier' })
    await send(context, world.admin, 'patch', `${world.base}/issues/${created.number}`, {
      assigneeId: world.member.id,
      version: 1,
    })
    await send(context, world.member, 'post', `${world.base}/issues/${created.number}/comments`, {
      body: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Je regarde ça demain matin.' }] },
        ],
      },
    })
    await finish(context, world, created.number)
    const planned = await sprint(context, world, 'Sprint 1')
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/start`, {
      startDate: '2027-03-01',
      endDate: '2027-03-15',
    })
    await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/complete`, {
      moveTo: 'backlog',
    })
    const version = await send(context, world.lead, 'post', `${world.base}/versions`, {
      name: '1.0',
    })
    await send(context, world.lead, 'post', `${world.base}/versions/${version.body.id}/release`, {})
    await newPage(context, await knowledgeBase(), 'Notes de conception', null, world.member)
  }

  it("raconte ce qui s'est passé, du plus récent au plus ancien, avec le détail de chaque genre", async () => {
    await run()

    const response = await feed('?limit=100')
    const events = response.body.events as Event[]

    expect(response.status).toBe(200)
    expect(kinds(events).sort()).toEqual(
      [
        'assigned',
        'comment_added',
        'issue_created',
        'page_created',
        'sprint_completed',
        'sprint_started',
        'status_changed',
        'version_released',
      ].sort(),
    )
    expect(events.map((event) => event.at)).toEqual(
      [...events.map((event) => event.at)].sort().reverse(),
    )
    expect(events.find((event) => event.kind === 'comment_added')?.detail.excerpt).toBe(
      'Je regarde ça demain matin.',
    )
    expect(events.find((event) => event.kind === 'status_changed')?.detail).toMatchObject({
      from: 'À faire',
      to: 'Terminé',
    })
    expect(events.find((event) => event.kind === 'sprint_started')?.detail.name).toBe('Sprint 1')
    expect(events.find((event) => event.kind === 'version_released')?.detail.name).toBe('1.0')
    expect(events.find((event) => event.kind === 'page_created')?.page?.title).toBe(
      'Notes de conception',
    )
  })

  it('pagine par curseur sans trou ni doublon, et refuse un curseur forgé', async () => {
    await run()
    const all = ((await feed('?limit=100')).body.events as Event[]).map((event) => event.id)

    const seen: string[] = []
    let cursor: string | null = null
    let pages = 0
    do {
      const page = await feed(`?limit=3${cursor === null ? '' : `&cursor=${cursor}`}`)
      seen.push(...(page.body.events as Event[]).map((event) => event.id))
      cursor = page.body.nextCursor
      pages += 1
    } while (cursor !== null && pages < 10)

    expect(seen).toEqual(all)
    expect(pages).toBe(Math.ceil(all.length / 3))
    expect((await feed('?cursor=forge')).status).toBe(400)
    expect((await feed('?limit=101')).status).toBe(400)
    expect((await feed('?kind=inconnu')).status).toBe(400)
  })

  it('filtre par genre (répétable) et par personne ; sans personne, les sprints et versions ne figurent pas', async () => {
    await run()

    const comments = await feed('?kind=comment_added')
    const two = await feed('?kind=sprint_started&kind=version_released')
    const byMember = await feed(`?actor=${world.member.id}`)

    expect(kinds(comments.body.events)).toEqual(['comment_added'])
    expect(kinds(two.body.events).sort()).toEqual(['sprint_started', 'version_released'])
    expect(
      (byMember.body.events as Event[]).every((event) => event.actor?.id === world.member.id),
    ).toBe(true)
    expect(kinds(byMember.body.events)).toContain('comment_added')
    expect(kinds(byMember.body.events)).not.toContain('sprint_started')
  })

  it('un projet illisible répond 404, sans rien révéler', async () => {
    await run()

    const response = await feed('', world.outsider)

    expect(response.status).toBe(404)
  })

  describe('lisibilité relue à chaque lecture', () => {
    it("une page sous restriction de lecture n'apparaît pas, ni son titre, à qui n'est pas sur la liste ; un administrateur d'instance non listé ne la voit pas non plus", async () => {
      world = await seedTicketWorld(context, SUFFIX, 'ACT')
      const space = await knowledgeBase()
      await newPage(context, space, 'Page ouverte', null, world.admin)
      const secret = await newPage(context, space, 'Page secrète', null, world.admin)
      await newPage(context, space, 'Enfant secret', secret, world.admin)
      const root = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
      await grantRole(
        context.prisma,
        { type: 'user', id: root.id },
        'project-admin',
        world.projectId,
      )
      expect(
        (
          await restrict(context, world.admin, secret, 'view', [
            user(world.admin),
            user(world.lead),
          ])
        ).status,
      ).toBe(200)

      const listed = await feed('?kind=page_created', world.lead)
      const member = await feed('?kind=page_created', world.member)
      const administrator = await feed('?kind=page_created', root)
      const home = await send(context, world.member, 'get', '/api/activity?kind=page_created')

      const titles = (body: { events: Event[] }): string[] =>
        body.events.map((event) => event.page?.title ?? '').sort()
      expect(titles(listed.body)).toEqual(['Enfant secret', 'Page ouverte', 'Page secrète'])
      expect(titles(member.body)).toEqual(['Page ouverte'])
      expect(titles(administrator.body)).toEqual(['Page ouverte'])
      expect(titles(home.body)).toEqual(['Page ouverte'])
      expect(JSON.stringify([member.body, administrator.body, home.body])).not.toContain('secr')
    })

    it("un ticket déplacé dans un projet que la personne ne lit pas disparaît du flux de l'ancien projet et du flux général", async () => {
      world = await seedTicketWorld(context, SUFFIX, 'ACT')
      const other = await seedTicketWorld(context, `b${SUFFIX}`, 'ACB')
      const moved = await ticket(context, world, { title: 'Voyageur' })
      await ticket(context, world, { title: 'Resté' })
      const before = await feed('?kind=issue_created', world.member)

      await context.prisma.issue.update({
        where: { id: moved.id },
        data: { projectId: other.projectId },
      })
      const after = await feed('?kind=issue_created', world.member)
      const general = await send(context, world.member, 'get', '/api/activity?kind=issue_created')
      const there = await send(
        context,
        other.viewer,
        'get',
        `${other.base}/activity?kind=issue_created`,
      )

      expect((before.body.events as Event[]).map((event) => event.issue?.key).sort()).toEqual([
        'ACT-1',
        'ACT-2',
      ])
      expect((after.body.events as Event[]).map((event) => event.issue?.key)).toEqual(['ACT-2'])
      expect(JSON.stringify([after.body, general.body])).not.toContain('Voyageur')
      expect(JSON.stringify(there.body)).toContain('Voyageur')
    })

    it("le flux général ne couvre que les projets lus : un projet sans accord n'y est ni listé ni compté", async () => {
      world = await seedTicketWorld(context, SUFFIX, 'ACT')
      const other = await seedTicketWorld(context, `b${SUFFIX}`, 'ACB')
      await ticket(context, world, { title: 'Visible' })
      await ticket(context, other, { title: 'Caché' })

      const mine = await send(context, world.member, 'get', '/api/activity?kind=issue_created')
      const nobody = await send(context, world.outsider, 'get', '/api/activity')

      expect(JSON.stringify(mine.body)).toContain('Visible')
      expect(JSON.stringify(mine.body)).not.toContain('Caché')
      expect(nobody.body).toEqual({ events: [], nextCursor: null })
    })
  })

  it('borne la lecture : une page ne dépasse jamais la limite, quel que soit le volume', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ACT')
    for (let i = 0; i < 12; i += 1) {
      await ticket(context, world, { title: `T${i}` })
    }

    const page = await feed('?limit=5')

    expect(page.body.events).toHaveLength(5)
    expect(page.body.nextCursor).not.toBeNull()
  })
})
