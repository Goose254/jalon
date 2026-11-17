import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@saved-filters.example.test'
const KEYS = ['SFA', 'SFB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

type Saved = { id: string; name: string; projectId: string | null; shared: boolean; mine: boolean }

describe('filtres enregistrés', () => {
  let context: AccountsContext
  let world: TicketWorld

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
    world = await seedTicketWorld(context, SUFFIX, 'SFA')
  }
  const create = (who: TicketWorld['member'], body: Record<string, unknown>) =>
    send(context, who, 'post', '/api/filters', {
      name: 'Mon filtre',
      projectId: world.projectId,
      query: { priority: ['high'] },
      ...body,
    })
  const names = async (who: TicketWorld['member'], query = ''): Promise<string[]> =>
    ((await send(context, who, 'get', `/api/filters${query}`)).body.filters as Saved[])
      .map((filter) => filter.name)
      .sort()
  const loseAccess = async (userId: string): Promise<void> => {
    await context.prisma.roleBinding.deleteMany({ where: { principalId: userId } })
    await context.app.get(AuthzService).bumpVersion()
  }

  describe('création et lecture', () => {
    it("crée un filtre de projet, d'abord privé, que son propriétaire retrouve", async () => {
      await seed()

      const created = await create(world.member, { name: 'Urgents' })

      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({
        name: 'Urgents',
        projectId: world.projectId,
        query: { priority: ['high'] },
        shared: false,
        mine: true,
        owner: { id: world.member.id },
      })
      expect(await names(world.member)).toEqual(['Urgents'])
      expect(await names(world.otherMember)).toEqual([])
    })

    it('un filtre sur tous les projets ne se partage pas, et se retrouve avec ou sans projet demandé', async () => {
      await seed()

      const cross = await create(world.member, {
        name: 'Mes tickets',
        projectId: null,
        query: { assignee: ['me'] },
      })
      const shared = await create(world.member, { name: 'Partagé', projectId: null, shared: true })

      expect(cross.status).toBe(201)
      expect(cross.body.projectId).toBeNull()
      expect(shared.status).toBe(400)
      await create(world.member, { name: 'Du projet' })
      expect(await names(world.member, `?project=${world.projectId}`)).toEqual([
        'Du projet',
        'Mes tickets',
      ])
      expect(await names(world.member, `?project=${UNKNOWN}`)).toEqual(['Mes tickets'])
    })

    it('partager demande project.settings.manage ; un filtre partagé se voit dans le projet', async () => {
      await seed()

      const refused = await create(world.member, { name: 'Équipe', shared: true })
      const shared = await create(world.admin, { name: 'Équipe', shared: true })

      expect(refused.status).toBe(403)
      expect(shared.status).toBe(201)
      expect(await names(world.viewer)).toEqual(['Équipe'])
      const seen = (await send(context, world.viewer, 'get', '/api/filters')).body
        .filters as Saved[]
      expect(seen[0]).toMatchObject({ shared: true, mine: false })
      expect(await names(world.outsider)).toEqual([])
    })

    it('juge le filtre comme la liste : forme, valeurs, projet et champs personnalisés', async () => {
      await seed()
      const field = await send(context, world.admin, 'post', `${world.base}/fields`, {
        name: 'Zone',
        kind: 'text',
      })
      const key = field.body.key as string
      const bad: Record<string, unknown>[] = [
        { query: { inconnu: 1 } },
        { query: { status: ['pas-un-id'] } },
        { query: { status: [] } },
        { query: { priority: 'high' } },
        { query: { sort: 'titre' } },
        { query: { project: [world.projectId] } },
        { query: { cf: { absent: 'x' } } },
        { projectId: null, query: { cf: { [key]: 'x' } } },
        { projectId: null, query: { project: ['pas-un-id'] } },
        { name: '' },
        { name: 'x'.repeat(101) },
        { autre: 1 },
      ]

      for (const body of bad) {
        expect((await create(world.member, body)).status, JSON.stringify(body)).toBe(400)
      }
      expect(
        (
          await create(world.member, {
            query: { cf: { [key]: 'nord' }, sort: 'dueDate', order: 'asc', watching: true },
          })
        ).status,
      ).toBe(201)
      expect(
        (await create(world.member, { projectId: null, query: { project: [world.projectId] } }))
          .status,
      ).toBe(201)
    })

    it('plafonne le nombre de filtres par compte (409)', async () => {
      await seed()
      await context.prisma.savedFilter.createMany({
        data: Array.from({ length: 200 }, (_, index) => ({
          ownerId: world.member.id,
          name: `f${index}`,
          query: {},
        })),
      })

      const refused = await create(world.member, {})

      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('filter_limit')
    })
  })

  describe('modification et suppression', () => {
    it('le propriétaire renomme et change la requête de son filtre ; un autre compte ne le voit pas (404)', async () => {
      await seed()
      const mine = await create(world.member, { name: 'Avant' })

      const renamed = await send(context, world.member, 'patch', `/api/filters/${mine.body.id}`, {
        name: 'Après',
        query: { status: [world.statuses['En cours']] },
      })
      const stranger = await send(
        context,
        world.otherMember,
        'patch',
        `/api/filters/${mine.body.id}`,
        { name: 'Pris' },
      )
      const strangerDelete = await send(
        context,
        world.otherMember,
        'delete',
        `/api/filters/${mine.body.id}`,
      )
      const admin = await send(context, world.admin, 'patch', `/api/filters/${mine.body.id}`, {
        name: 'Pris',
      })

      expect(renamed.status).toBe(200)
      expect(renamed.body).toMatchObject({
        name: 'Après',
        query: { status: [world.statuses['En cours']] },
      })
      expect([stranger.status, strangerDelete.status, admin.status]).toEqual([404, 404, 404])
      expect(await names(world.member)).toEqual(['Après'])
    })

    it('un filtre partagé se modifie et se supprime avec project.settings.manage, pas par un autre membre (403)', async () => {
      await seed()
      const shared = await create(world.member, { name: 'Équipe' })
      await context.prisma.savedFilter.update({
        where: { id: shared.body.id },
        data: { shared: true },
      })

      const byMember = await send(
        context,
        world.otherMember,
        'patch',
        `/api/filters/${shared.body.id}`,
        { name: 'Non' },
      )
      const byMemberDelete = await send(
        context,
        world.otherMember,
        'delete',
        `/api/filters/${shared.body.id}`,
      )
      const byAdmin = await send(context, world.admin, 'patch', `/api/filters/${shared.body.id}`, {
        name: 'Oui',
      })
      const deleted = await send(context, world.admin, 'delete', `/api/filters/${shared.body.id}`)

      expect([byMember.status, byMemberDelete.status]).toEqual([403, 403])
      expect(byAdmin.status).toBe(200)
      expect(deleted.status).toBe(204)
      expect(await names(world.member)).toEqual([])
    })

    it('partager un filtre existant demande aussi project.settings.manage ; le retirer du partage est libre', async () => {
      await seed()
      const mine = await create(world.member, {})

      const refused = await send(context, world.member, 'patch', `/api/filters/${mine.body.id}`, {
        shared: true,
      })
      const asAdmin = await create(world.admin, { name: 'Admin' })
      const shared = await send(context, world.admin, 'patch', `/api/filters/${asAdmin.body.id}`, {
        shared: true,
      })
      const unshared = await send(
        context,
        world.admin,
        'patch',
        `/api/filters/${asAdmin.body.id}`,
        { shared: false },
      )

      expect(refused.status).toBe(403)
      expect([shared.status, shared.body.shared, unshared.status, unshared.body.shared]).toEqual([
        200,
        true,
        200,
        false,
      ])
    })

    it('refuse un corps vide ou étranger (400) et un identifiant inconnu (404)', async () => {
      await seed()
      const mine = await create(world.member, {})

      for (const body of [
        {},
        { projectId: null },
        { autre: 1 },
        { query: { inconnu: 1 } },
        { shared: 'oui' },
      ]) {
        expect(
          (await send(context, world.member, 'patch', `/api/filters/${mine.body.id}`, body)).status,
          JSON.stringify(body),
        ).toBe(400)
      }
      expect(
        (await send(context, world.member, 'patch', `/api/filters/${UNKNOWN}`, { name: 'x' }))
          .status,
      ).toBe(404)
      expect((await send(context, world.member, 'delete', `/api/filters/${UNKNOWN}`)).status).toBe(
        404,
      )
      expect((await send(context, world.member, 'delete', '/api/filters/pas-un-id')).status).toBe(
        404,
      )
      expect(
        (await send(context, world.member, 'delete', `/api/filters/${mine.body.id}`)).status,
      ).toBe(204)
    })
  })

  describe('accès perdu', () => {
    it("ne sert plus un filtre dont le projet n'est plus lisible, le sien comme un filtre partagé, ni ne le laisse modifier", async () => {
      await seed()
      const own = await create(world.otherMember, { name: 'Privé' })
      await create(world.admin, { name: 'Partagé', shared: true })
      await create(world.otherMember, { name: 'Global', projectId: null })
      expect(await names(world.otherMember)).toEqual(['Global', 'Partagé', 'Privé'])

      await loseAccess(world.otherMember.id)

      expect(await names(world.otherMember)).toEqual(['Global'])
      expect(await names(world.otherMember, `?project=${world.projectId}`)).toEqual(['Global'])
      const patch = await send(context, world.otherMember, 'patch', `/api/filters/${own.body.id}`, {
        name: 'x',
      })
      const remove = await send(context, world.otherMember, 'delete', `/api/filters/${own.body.id}`)
      const unknown = await send(context, world.otherMember, 'delete', `/api/filters/${UNKNOWN}`)
      expect([patch.status, remove.status]).toEqual([404, 404])
      expect(remove.body).toEqual(unknown.body)
      expect(await context.prisma.savedFilter.count({ where: { id: own.body.id } })).toBe(1)
    })

    it('un projet illisible ou inconnu répond le même 404 à la création', async () => {
      await seed()
      const other = await seedTicketWorld(context, `2${SUFFIX}`, 'SFB')

      const hidden = await send(context, world.member, 'post', '/api/filters', {
        name: 'x',
        projectId: other.projectId,
        query: {},
      })
      const unknown = await send(context, world.member, 'post', '/api/filters', {
        name: 'x',
        projectId: UNKNOWN,
        query: {},
      })

      expect([hidden.status, unknown.status]).toEqual([404, 404])
      expect(hidden.body).toEqual(unknown.body)
      expect(await context.prisma.savedFilter.count({ where: { ownerId: world.member.id } })).toBe(
        0,
      )
    })
  })
})
