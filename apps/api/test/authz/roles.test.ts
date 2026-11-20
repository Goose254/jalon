import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seedWorld } from './world.js'
import type { World } from './world.js'
import { AuthzService } from '../../src/authz/authz.service.js'
import { InvalidRoleKeysError, ReservedRoleSlugError, RoleRepo } from '../../src/authz/role.repo.js'
import { createAccountsApp, captureLogs } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { grantRole } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

describe('évaluation des droits : rôles et clés exposées', () => {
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

  describe('rôles système', () => {
    it('ignore une ligne de rôle système dont la liste de clés a été altérée en base', async () => {
      await context.prisma.role.update({
        where: { slug: 'project-viewer' },
        data: { keys: ['project.settings.manage', 'project.archive', 'project.members.manage'] },
      })
      await authz.bumpVersion()
      try {
        const viewer = await world.cookieOf('viewerA')

        const read = await call(context, 'get', project(world.projectA.id), viewer)
        const settings = await call(context, 'patch', project(world.projectA.id), viewer)
        const archive = await call(context, 'post', project(world.projectA.id, '/archive'), viewer)

        expect([read.status, settings.status, archive.status]).toEqual([200, 403, 403])
      } finally {
        await context.prisma.role.update({ where: { slug: 'project-viewer' }, data: { keys: [] } })
        await authz.bumpVersion()
      }
    })

    it("n'accorde rien par un rôle marqué système dont l'identifiant le code ne connaît pas", async () => {
      const role = await context.prisma.role.create({
        data: {
          slug: 'project-rogue',
          name: 'Intrus',
          scope: 'project',
          keys: ['project.read', 'project.archive'],
          isSystem: true,
        },
      })
      await grantRole(
        context.prisma,
        { type: 'user', id: world.userIds.noGrant },
        'project-rogue',
        world.projectA.id,
      )
      await authz.bumpVersion()
      try {
        const logs = await captureLogs(async () => {
          const response = await call(
            context,
            'get',
            project(world.projectA.id),
            await world.cookieOf('noGrant'),
          )
          expect(response.status).toBe(404)
        })

        expect(logs).toContain('rôle système inconnu : project-rogue')
      } finally {
        await context.prisma.roleBinding.deleteMany({ where: { roleId: role.id } })
        await context.prisma.role.delete({ where: { id: role.id } })
        await authz.bumpVersion()
      }
    })
  })

  describe('rôles personnalisés', () => {
    it('écarte à la lecture une clé inconnue ou hors portée présente en base, et la journalise', async () => {
      await context.prisma.role.update({
        where: { slug: 'matrix-auditor' },
        data: { keys: ['instance.audit.read', 'inconnue.cle', 'project.read'] },
      })
      await authz.bumpVersion()
      try {
        const cookie = await world.cookieOf('customAuditor')
        let logs = ''
        let audit = 0
        logs = await captureLogs(async () => {
          audit = (await call(context, 'get', '/api/admin/audit-events', cookie)).status
        })
        const users = await call(context, 'get', '/api/admin/users', cookie)
        const project = await call(context, 'get', `/api/projects/${world.projectA.id}`, cookie)

        expect([audit, users.status, project.status]).toEqual([200, 403, 404])
        expect(logs).toContain('inconnue.cle')
        expect(logs).toContain('project.read')
      } finally {
        await context.prisma.role.update({
          where: { slug: 'matrix-auditor' },
          data: { keys: ['instance.audit.read'] },
        })
        await authz.bumpVersion()
      }
    })

    it("refuse à l'écriture une clé inconnue, une clé hors portée et l'identifiant d'un rôle système", async () => {
      const roles = context.app.get(RoleRepo)
      const attempts = [
        roles.createCustom({
          slug: 'matrix-bad-1',
          name: 'X',
          scope: 'instance',
          keys: ['inconnue.cle'],
        }),
        roles.createCustom({
          slug: 'matrix-bad-2',
          name: 'X',
          scope: 'instance',
          keys: ['project.read'],
        }),
        roles.createCustom({
          slug: 'matrix-bad-3',
          name: 'X',
          scope: 'project',
          keys: ['instance.users.manage'],
        }),
      ]

      for (const attempt of attempts) {
        await expect(attempt).rejects.toBeInstanceOf(InvalidRoleKeysError)
      }
      await expect(
        roles.createCustom({ slug: 'project-admin', name: 'X', scope: 'project', keys: [] }),
      ).rejects.toBeInstanceOf(ReservedRoleSlugError)
      expect(
        await context.prisma.role.count({ where: { slug: { startsWith: 'matrix-bad' } } }),
      ).toBe(0)
    })

    it('enregistre un rôle valide sans doublon de clé', async () => {
      const created = await context.app.get(RoleRepo).createCustom({
        slug: 'matrix-ok',
        name: 'Valide',
        scope: 'project',
        keys: ['project.read', 'project.read', 'sprint.manage'],
      })

      expect(created.keys).toEqual(['project.read', 'sprint.manage'])
      await context.prisma.role.delete({ where: { id: created.id } })
    })
  })

  describe('indicateur et clés exposés', () => {
    it("l'ancienne colonne n'est plus lue : elle n'accorde rien", async () => {
      await context.prisma.user.update({
        where: { id: world.userIds.noGrant },
        data: { isInstanceAdmin: true },
      })
      try {
        const cookie = await world.cookieOf('noGrant')

        const me = await call(context, 'get', '/api/auth/me', cookie)
        const users = await call(context, 'get', '/api/admin/users', cookie)

        expect(me.body).toMatchObject({ isInstanceAdmin: false, instancePermissions: [] })
        expect(users.status).toBe(403)
      } finally {
        await context.prisma.user.update({
          where: { id: world.userIds.noGrant },
          data: { isInstanceAdmin: false },
        })
      }
    })

    it('/me dérive isInstanceAdmin et instancePermissions des accords, groupes compris', async () => {
      const group = await context.prisma.group.create({ data: { name: 'matrix-admins' } })
      await context.prisma.groupMember.create({
        data: { groupId: group.id, userId: world.userIds.noGrant },
      })
      await grantRole(context.prisma, { type: 'group', id: group.id }, 'instance-admin')
      await authz.bumpVersion()
      try {
        const cookie = await world.cookieOf('noGrant')

        const me = await call(context, 'get', '/api/auth/me', cookie)
        const creator = await call(
          context,
          'get',
          '/api/auth/me',
          await world.cookieOf('projectCreator'),
        )

        expect(me.body.isInstanceAdmin).toBe(true)
        expect(me.body.instancePermissions).toHaveLength(10)
        expect(creator.body).toMatchObject({
          isInstanceAdmin: false,
          instancePermissions: ['instance.projects.create'],
        })
      } finally {
        await context.prisma.group.delete({ where: { id: group.id } })
        await authz.bumpVersion()
      }
    })

    it("expose la clé d'appelant dont les phases suivantes ont besoin pour borner une attribution", async () => {
      const keys = await authz.keysAt(
        { userId: world.userIds.adminA },
        { projectId: world.projectA.id },
      )
      const none = await authz.keysAt(
        { userId: world.userIds.adminA },
        { projectId: world.projectB.id },
      )

      expect(keys.has('project.members.manage')).toBe(true)
      expect(none.size).toBe(0)
      expect(await authz.readableProjectIds({ userId: world.userIds.groupMemberA })).toEqual([
        world.projectA.id,
      ])
    })
  })
})
