import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { AuthzRepo } from '../../src/authz/authz.repo.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { SnapshotCache } from '../../src/authz/snapshot.cache.js'
import { SessionService } from '../../src/session/session.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { grantRole } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

const UNKNOWN = '00000000-0000-7000-8000-000000000009'
const snapshotKey = (userId: string): string => `jalon:authz:snapshot:${userId}`

describe('évaluation des droits : cache, invalidation et pannes', () => {
  let context: AccountsContext
  let world: World
  let authz: AuthzService
  const project = (id: string, suffix = ''): string => `/api/projects/${id}${suffix}`

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedWorld(context)
    authz = context.app.get(AuthzService)
  })

  afterAll(async () => {
    await world.cleanup()
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('pannes : tout refuse', () => {
    it("une panne du cache refuse la route d'instance et la route de projet", async () => {
      vi.spyOn(context.app.get(SnapshotCache), 'read').mockRejectedValue(
        new Error('Valkey indisponible'),
      )

      const instance = await call(
        context,
        'get',
        '/api/admin/users',
        await world.cookieOf('instanceAdmin'),
      )
      const scoped = await call(
        context,
        'get',
        project(world.projectA.id),
        await world.cookieOf('adminA'),
      )

      expect([instance.status, scoped.status]).toEqual([403, 403])
    })

    it('une panne de la base des accords refuse, sans rien mettre en cache', async () => {
      await authz.bumpVersion()
      await context.valkey.client.del(snapshotKey(world.userIds.instanceAdmin))
      vi.spyOn(context.app.get(AuthzRepo), 'grantsOf').mockRejectedValue(
        new Error('base indisponible'),
      )

      const response = await call(
        context,
        'get',
        '/api/admin/users',
        await world.cookieOf('instanceAdmin'),
      )

      expect(response.status).toBe(403)
      expect(await context.valkey.client.exists(snapshotKey(world.userIds.instanceAdmin))).toBe(0)
    })
  })

  describe('cache et invalidation', () => {
    it("un compte désactivé ou inconnu n'a aucune clé et rien n'est mis en cache pour lui", async () => {
      await authz.bumpVersion()

      const deactivated = await authz.snapshotFor(world.userIds.deactivated)
      const unknown = await authz.snapshotFor(UNKNOWN)

      expect(deactivated.instance.size + unknown.instance.size).toBe(0)
      expect(await context.valkey.client.exists(snapshotKey(world.userIds.deactivated))).toBe(0)
      expect(await context.valkey.client.exists(snapshotKey(UNKNOWN))).toBe(0)
    })

    it("met en cache le jeu d'un compte actif avec une durée de vie bornée", async () => {
      await authz.bumpVersion()
      await authz.snapshotFor(world.userIds.memberA)

      const ttl = await context.valkey.client.ttl(snapshotKey(world.userIds.memberA))

      expect(ttl).toBeGreaterThan(0)
      expect(ttl).toBeLessThanOrEqual(600)
    })

    it("sert le jeu du cache jusqu'au relèvement de la version, puis le reconstruit", async () => {
      const userId = world.userIds.noGrant
      const cookie = await world.cookieOf('noGrant')
      await authz.bumpVersion()
      expect((await call(context, 'get', '/api/admin/users', cookie)).status).toBe(403)

      await grantRole(context.prisma, { type: 'user', id: userId }, 'instance-admin')
      const cached = await call(context, 'get', '/api/admin/users', cookie)
      await authz.bumpVersion()
      const fresh = await call(context, 'get', '/api/admin/users', cookie)
      await context.prisma.roleBinding.deleteMany({ where: { principalId: userId } })
      await authz.bumpVersion()

      expect([cached.status, fresh.status]).toEqual([403, 200])
    })

    it("une rétrogradation prend effet à la requête suivante, sans attendre l'échéance du cache", async () => {
      const target = await context.prisma.user.create({
        data: { email: 'demoted@matrix.example.test', displayName: 'Cible', status: 'active' },
      })
      await grantRole(context.prisma, { type: 'user', id: target.id }, 'instance-admin')
      const targetCookie = (
        await context.app.get(SessionService).create({
          userId: target.id,
          ip: null,
          userAgent: null,
          method: 'local',
        })
      ).replace(/^/, 'jalon_sid=')
      const actor = await world.cookieOf('instanceAdmin')
      expect((await call(context, 'get', '/api/admin/users', targetCookie)).status).toBe(200)

      const demote = await call(context, 'patch', `/api/admin/users/${target.id}`, actor).send({
        isInstanceAdmin: false,
      })
      const after = await call(context, 'get', '/api/admin/users', targetCookie)

      expect([demote.status, after.status]).toEqual([200, 403])
    })

    it('la désactivation supprime le jeu du compte et le refuse aussitôt', async () => {
      const target = await context.prisma.user.create({
        data: {
          email: 'deactivated-now@matrix.example.test',
          displayName: 'Cible',
          status: 'active',
        },
      })
      await grantRole(
        context.prisma,
        { type: 'user', id: target.id },
        'project-member',
        world.projectA.id,
      )
      const cookie = `jalon_sid=${await context.app.get(SessionService).create({
        userId: target.id,
        ip: null,
        userAgent: null,
        method: 'local',
      })}`
      expect((await call(context, 'get', project(world.projectA.id), cookie)).status).toBe(200)
      expect(await context.valkey.client.exists(snapshotKey(target.id))).toBe(1)

      const deactivate = await call(
        context,
        'post',
        `/api/admin/users/${target.id}/deactivate`,
        await world.cookieOf('instanceAdmin'),
      )

      expect(deactivate.status).toBe(200)
      expect(await context.valkey.client.exists(snapshotKey(target.id))).toBe(0)
      expect((await call(context, 'get', project(world.projectA.id), cookie)).status).toBe(401)
      expect((await authz.snapshotFor(target.id)).projects.size).toBe(0)
    })

    it('une base Valkey vidée ne ressuscite aucun ancien jeu : la version est recréée', async () => {
      const cookie = await world.cookieOf('memberA')
      expect((await call(context, 'get', project(world.projectA.id), cookie)).status).toBe(200)
      const before = await context.valkey.client.get('jalon:authz:version')

      await flushTestValkey(context.valkey.client)
      const sessionCookie = await world.cookieOf('memberA')
      const after = await call(context, 'get', project(world.projectA.id), sessionCookie)

      expect(after.status).toBe(200)
      expect(await context.valkey.client.get('jalon:authz:version')).not.toBe(before)
    })

    it('ignore une entrée de cache périmée, illisible ou portant une clé inconnue', async () => {
      const userId = world.userIds.memberA
      const key = snapshotKey(userId)
      await authz.bumpVersion()
      const version = (await context.valkey.client.get('jalon:authz:version'))!
      const entry = (keys: string[], v: string): string =>
        JSON.stringify({
          version: v,
          instanceRoles: [],
          instance: [],
          projects: { [world.projectA.id]: keys },
          spaces: {},
        })

      await context.valkey.client.set(key, entry(['project.read', 'project.archive'], '0'))
      const stale = await authz.keysAt({ userId }, { projectId: world.projectA.id })
      await context.valkey.client.set(key, '{pas du json')
      const garbled = await authz.keysAt({ userId }, { projectId: world.projectA.id })
      await context.valkey.client.set(
        key,
        entry(['project.read', 'inconnue.cle', 'instance.users.manage'], version),
      )
      const poisoned = await authz.keysAt({ userId }, { projectId: world.projectA.id })

      expect(stale.has('project.archive')).toBe(false)
      expect(garbled.has('project.read')).toBe(true)
      expect([...poisoned]).toEqual(['project.read'])
    })
  })
})
