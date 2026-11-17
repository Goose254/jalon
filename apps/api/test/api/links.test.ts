import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@links.example.test'
const OTHER_SUFFIX = '@links-other.example.test'

describe('liens entre tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['LKA'])
    await purgeTickets(context, OTHER_SUFFIX, ['LKB'])
    await flushTestValkey(context.valkey.client)
  })

  /** Deux tickets (`LKA-1` déclaré par `member`, `LKA-2` par `otherMember`). */
  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'LKA')
    await createIssue(context, world, world.member)
    await createIssue(context, world, world.otherMember)
  }
  const path = (number: number, suffix = ''): string =>
    `${world.base}/issues/${number}/links${suffix}`
  const link = (who: TicketWorld['member'], from: number, type: string, targetKey: string) =>
    send(context, who, 'post', path(from), { type, targetKey })

  it('crée un lien et le montre des deux côtés avec le bon sens', async () => {
    await seed()

    const created = await link(world.member, 1, 'blocks', 'LKA-2')
    const fromSource = await send(context, world.viewer, 'get', path(1))
    const fromTarget = await send(context, world.viewer, 'get', path(2))

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      type: 'blocks',
      relation: 'blocks',
      issue: { visible: true, key: 'LKA-2', title: 'Un ticket', status: { name: 'À faire' } },
    })
    expect(fromSource.body.links).toHaveLength(1)
    expect(fromSource.body.links[0]).toMatchObject({ relation: 'blocks', issue: { key: 'LKA-2' } })
    expect(fromTarget.body.links).toHaveLength(1)
    expect(fromTarget.body.links[0]).toMatchObject({
      id: created.body.id,
      relation: 'blocked_by',
      issue: { key: 'LKA-1' },
    })
    expect(await context.prisma.issueLink.count()).toBe(1)
  })

  it.each([
    ['duplicates', 'duplicates', 'duplicated_by'],
    ['relates', 'relates', 'relates'],
  ])('le type %s se lit %s côté source et %s côté cible', async (type, source, target) => {
    await seed()

    await link(world.member, 1, type, 'LKA-2')

    expect((await send(context, world.member, 'get', path(1))).body.links[0].relation).toBe(source)
    expect((await send(context, world.member, 'get', path(2))).body.links[0].relation).toBe(target)
  })

  it('refuse un doublon dans un sens comme dans l autre, et accepte un autre type', async () => {
    await seed()
    await link(world.lead, 1, 'blocks', 'LKA-2')

    const same = await link(world.lead, 1, 'blocks', 'LKA-2')
    const reversed = await link(world.lead, 2, 'blocks', 'LKA-1')
    const otherType = await link(world.lead, 2, 'relates', 'LKA-1')

    expect([same.status, reversed.status, otherType.status]).toEqual([409, 409, 201])
    expect(same.body).toMatchObject({ reason: 'link_exists' })
    expect(await context.prisma.issueLink.count()).toBe(2)
  })

  it('refuse un lien vers soi-même, une clé inconnue ou mal formée et un type inconnu', async () => {
    await seed()

    const results = await Promise.all([
      link(world.lead, 1, 'blocks', 'LKA-1'),
      link(world.lead, 1, 'blocks', 'LKA-99'),
      link(world.lead, 1, 'blocks', 'ZZZ-1'),
      link(world.lead, 1, 'blocks', 'pas une cle'),
      link(world.lead, 1, 'follows', 'LKA-2'),
      send(context, world.lead, 'post', path(1), { type: 'blocks' }),
      send(context, world.lead, 'post', path(1), { type: 'blocks', targetKey: 'LKA-2', x: 1 }),
    ])

    expect(results.map((result) => result.status)).toEqual([400, 400, 400, 400, 400, 400, 400])
    expect(await context.prisma.issueLink.count()).toBe(0)
  })

  describe('droits', () => {
    it("issue.edit.own relie un ticket dont on est le déclarant, pas celui d'un autre", async () => {
      await seed()

      const own = await link(world.member, 1, 'relates', 'LKA-2')
      const foreign = await link(world.member, 2, 'relates', 'LKA-1')
      const viewer = await link(world.viewer, 1, 'blocks', 'LKA-2')
      const stranger = await link(world.outsider, 1, 'blocks', 'LKA-2')

      expect([own.status, foreign.status, viewer.status, stranger.status]).toEqual([
        201, 403, 403, 404,
      ])
    })

    it('issue.edit.any relie tout ticket', async () => {
      await seed()

      expect((await link(world.lead, 2, 'blocks', 'LKA-1')).status).toBe(201)
    })

    it('la suppression suit les mêmes droits, depuis l une ou l autre extrémité', async () => {
      await seed()
      const created = await link(world.lead, 1, 'blocks', 'LKA-2')

      const viewer = await send(context, world.viewer, 'delete', path(1, `/${created.body.id}`))
      const foreign = await send(context, world.member, 'delete', path(2, `/${created.body.id}`))
      const fromTarget = await send(
        context,
        world.otherMember,
        'delete',
        path(2, `/${created.body.id}`),
      )

      expect([viewer.status, foreign.status, fromTarget.status]).toEqual([403, 403, 204])
      expect(await context.prisma.issueLink.count()).toBe(0)
    })

    it('un lien inconnu, ou celui d un autre ticket, répond 404', async () => {
      await seed()
      await createIssue(context, world, world.member)
      const created = await link(world.lead, 1, 'blocks', 'LKA-2')

      const elsewhere = await send(context, world.lead, 'delete', path(3, `/${created.body.id}`))
      const unknown = await send(
        context,
        world.lead,
        'delete',
        path(1, '/00000000-0000-7000-8000-000000000009'),
      )

      expect([elsewhere.status, unknown.status]).toEqual([404, 404])
    })
  })

  describe('autre projet', () => {
    const seedOther = async (): Promise<TicketWorld> => {
      const other = await seedTicketWorld(context, OTHER_SUFFIX, 'LKB')
      await createIssue(context, other, other.admin, { title: 'Secret de B' })
      // `lead` lit aussi le projet B : lui seul peut relier les deux projets.
      await grantRole(
        context.prisma,
        { type: 'user', id: world.lead.id },
        'project-member',
        other.projectId,
      )

      return other
    }

    it("montre un ticket d'un projet illisible comme `{ visible: false }`, sans clé ni titre", async () => {
      await seed()
      const other = await seedOther()
      const created = await send(context, world.lead, 'post', path(1), {
        type: 'relates',
        targetKey: 'LKB-1',
      })

      const visible = await send(context, world.lead, 'get', path(1))
      const hidden = await send(context, world.viewer, 'get', path(1))
      const fromOther = await send(context, other.admin, 'get', `${other.base}/issues/1/links`)

      expect(created.status).toBe(201)
      expect(visible.body.links[0].issue).toMatchObject({
        visible: true,
        key: 'LKB-1',
        title: 'Secret de B',
      })
      expect(hidden.body.links[0].issue).toEqual({ visible: false })
      expect(JSON.stringify(hidden.body)).not.toContain('Secret de B')
      expect(JSON.stringify(hidden.body)).not.toContain('LKB')
      expect(fromOther.body.links[0].issue).toEqual({ visible: false })
      expect(JSON.stringify(fromOther.body)).not.toContain('LKA')
    })

    it('un projet illisible répond comme une clé inconnue', async () => {
      await seed()
      await seedOther()

      const unreadable = await link(world.member, 1, 'relates', 'LKB-1')
      const unknown = await link(world.member, 1, 'relates', 'LKA-99')

      expect(unreadable.status).toBe(400)
      expect(unreadable.body).toEqual(unknown.body)
    })

    it('un lien disparaît avec son ticket', async () => {
      await seed()
      const other = await seedOther()
      await send(context, world.lead, 'post', path(1), { type: 'relates', targetKey: 'LKB-1' })

      await send(context, other.admin, 'delete', `${other.base}/issues/1`)

      expect((await send(context, world.lead, 'get', path(1))).body.links).toEqual([])
    })
  })

  it("écrit l'ajout et le retrait dans l'historique du ticket d'où l'on agit, et compte les liens", async () => {
    await seed()
    const created = await link(world.lead, 1, 'blocks', 'LKA-2')
    expect(
      (await send(context, world.viewer, 'get', `${world.base}/issues/2`)).body.linkCount,
    ).toBe(1)

    await send(context, world.lead, 'delete', path(1, `/${created.body.id}`))

    const history = (await send(context, world.lead, 'get', `${world.base}/issues/1/history`)).body
      .changes
    expect(history.slice(1)).toMatchObject([
      { field: 'link', before: null, after: { name: 'LKA-2', relation: 'blocks' } },
      { field: 'link', before: { name: 'LKA-2', relation: 'blocks' }, after: null },
    ])
    expect(
      (await send(context, world.viewer, 'get', `${world.base}/issues/2`)).body.linkCount,
    ).toBe(0)
  })
})
