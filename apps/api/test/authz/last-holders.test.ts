import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { UserService } from '../../src/identity/user.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearInstanceAdmins, grantRole } from '../support/authz.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@holders.example.test'

describe('derniers administrateurs : projet et instance, par toutes les routes', () => {
  let context: AccountsContext
  let manager: Person
  let projectId: string

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    await clearInstanceAdmins(context.prisma)
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-holders',
        name: 'Suite gestion',
        scope: 'instance',
        keys: ['instance.roles.manage', 'instance.groups.manage'],
      },
    })
    manager = await person(context, `manager${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: manager.id }, role.slug)
    projectId = (await context.prisma.project.create({ data: { key: 'LHA', name: 'L' } })).id
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['LHA'])
    await flushTestValkey(context.valkey.client)
  })

  const admin = async (name: string, instance = false): Promise<Person> => {
    const who = await person(context, `${name}${SUFFIX}`)
    await grantRole(
      context.prisma,
      { type: 'user', id: who.id },
      instance ? 'instance-admin' : 'project-admin',
      instance ? null : projectId,
    )

    return who
  }

  const bindingOf = async (who: Person, role: string): Promise<string> =>
    (
      await context.prisma.roleBinding.findFirstOrThrow({
        where: { principalId: who.id, role: { slug: role } },
      })
    ).id

  const group = async (
    name: string,
    members: Person[],
    role: string,
    project = false,
  ): Promise<string> => {
    const created = await context.prisma.group.create({ data: { name: `suite-${name}` } })
    for (const member of members) {
      await context.prisma.groupMember.create({ data: { groupId: created.id, userId: member.id } })
    }
    await grantRole(
      context.prisma,
      { type: 'group', id: created.id },
      role,
      project ? projectId : null,
    )

    return created.id
  }

  const hasInstanceAdmin = (): Promise<boolean> =>
    context.app.get(UserService).hasActiveInstanceAdmin()
  const projectAdmins = (): Promise<number> =>
    context.prisma.roleBinding.count({
      where: { scopeId: projectId, role: { slug: 'project-admin' } },
    })
  const dropMember = (actor: Person, bindingId: string): ReturnType<typeof send> =>
    send(context, actor, 'delete', `/api/projects/${projectId}/members/${bindingId}`)

  describe('projet', () => {
    it('le dernier project-admin ne peut être ni retiré ni rétrogradé, tant qu’aucun autre ne reste', async () => {
      const only = await admin('only')
      const binding = await bindingOf(only, 'project-admin')

      const downgrade = await send(
        context,
        only,
        'patch',
        `/api/projects/${projectId}/members/${binding}`,
        { role: 'project-viewer' },
      )
      const remove = await dropMember(only, binding)

      expect([downgrade.status, remove.status]).toEqual([409, 409])
      expect(remove.body).toMatchObject({ reason: 'last_admin' })
      expect(await projectAdmins()).toBe(1)
    })

    it('avec un second administrateur, le premier peut partir ou être rétrogradé, puis le dernier est protégé', async () => {
      const first = await admin('first')
      const second = await admin('second')

      const removed = await dropMember(first, await bindingOf(first, 'project-admin'))
      const last = await dropMember(second, await bindingOf(second, 'project-admin'))

      expect([removed.status, last.status]).toEqual([204, 409])
    })

    it('un administrateur par groupe compte : l’accord direct peut partir, celui du groupe est alors le dernier', async () => {
      const direct = await admin('direct')
      const viaGroup = await person(context, `via${SUFFIX}`)
      const groupId = await group('padmins', [viaGroup], 'project-admin', true)
      const groupBinding = (
        await context.prisma.roleBinding.findFirstOrThrow({ where: { principalId: groupId } })
      ).id

      const removedDirect = await dropMember(viaGroup, await bindingOf(direct, 'project-admin'))
      const lastGroup = await dropMember(viaGroup, groupBinding)

      expect([removedDirect.status, lastGroup.status]).toEqual([204, 409])
    })

    it('supprimer le groupe ou en retirer le dernier membre actif est refusé quand il porte le dernier administrateur', async () => {
      const member = await person(context, `member${SUFFIX}`)
      const groupId = await group('only-padmin', [member], 'project-admin', true)

      const removeMember = await send(
        context,
        manager,
        'delete',
        `/api/admin/groups/${groupId}/members/${member.id}`,
      )
      const deleteGroup = await send(context, manager, 'delete', `/api/admin/groups/${groupId}`)

      expect([removeMember.status, deleteGroup.status]).toEqual([409, 409])
      expect(await context.prisma.groupMember.count({ where: { groupId } })).toBe(1)
      expect(await context.prisma.group.count({ where: { id: groupId } })).toBe(1)
    })

    it('deux retraits simultanés des deux seuls administrateurs : un seul passe', async () => {
      for (let round = 0; round < 3; round += 1) {
        await context.prisma.roleBinding.deleteMany({ where: { scopeId: projectId } })
        const a = await admin(`a${round}`)
        const b = await admin(`b${round}`)

        const results = await Promise.all([
          dropMember(a, await bindingOf(a, 'project-admin')),
          dropMember(b, await bindingOf(b, 'project-admin')),
        ])

        expect(results.map((r) => r.status).sort(), `tour ${round}`).toEqual([204, 409])
        expect(await projectAdmins()).toBe(1)
      }
    })

    it('un retrait et une rétrogradation simultanés ne laissent jamais le projet sans administrateur', async () => {
      const a = await admin('a')
      const b = await admin('b')
      const bindingA = await bindingOf(a, 'project-admin')
      const bindingB = await bindingOf(b, 'project-admin')

      await Promise.all([
        dropMember(a, bindingA),
        send(context, b, 'patch', `/api/projects/${projectId}/members/${bindingB}`, {
          role: 'project-viewer',
        }),
      ])

      expect(await projectAdmins()).toBe(1)
    })
  })

  describe('instance', () => {
    it("le dernier administrateur direct ne perd pas son rôle par le retrait d'accord", async () => {
      const only = await admin('only', true)

      const response = await send(
        context,
        manager,
        'delete',
        `/api/admin/grants/${await bindingOf(only, 'instance-admin')}`,
      )

      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({ reason: 'last_admin' })
      expect(await hasInstanceAdmin()).toBe(true)
    })

    it('le groupe qui porte le dernier administrateur ne se supprime pas et ne perd pas son dernier membre', async () => {
      const member = await person(context, `member${SUFFIX}`)
      const groupId = await group('iadmins', [member], 'instance-admin')
      const bindingId = (
        await context.prisma.roleBinding.findFirstOrThrow({ where: { principalId: groupId } })
      ).id

      const results = await Promise.all([
        send(context, manager, 'delete', `/api/admin/groups/${groupId}/members/${member.id}`),
        send(context, manager, 'delete', `/api/admin/groups/${groupId}`),
        send(context, manager, 'delete', `/api/admin/grants/${bindingId}`),
      ])

      expect(results.map((r) => r.status)).toEqual([409, 409, 409])
      expect(await hasInstanceAdmin()).toBe(true)
    })

    it("supprimer le rôle d'administrateur est refusé : c'est un rôle système", async () => {
      const only = await admin('only', true)
      const role = await context.prisma.role.findUniqueOrThrow({
        where: { slug: 'instance-admin' },
      })

      const response = await send(context, manager, 'delete', `/api/admin/roles/${role.id}`)

      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({ reason: 'system_role' })
      expect(await bindingOf(only, 'instance-admin')).toBeDefined()
    })

    it('retrait d’accord et suppression de groupe simultanés : un administrateur reste, quel que soit l’ordre', async () => {
      for (let round = 0; round < 3; round += 1) {
        await clearInstanceAdmins(context.prisma)
        const direct = await admin(`direct${round}`, true)
        const member = await person(context, `gm${round}${SUFFIX}`)
        const groupId = await group(`conc${round}`, [member], 'instance-admin')

        const results = await Promise.all([
          send(
            context,
            manager,
            'delete',
            `/api/admin/grants/${await bindingOf(direct, 'instance-admin')}`,
          ),
          send(context, manager, 'delete', `/api/admin/groups/${groupId}`),
        ])

        expect(results.map((r) => r.status).sort(), `tour ${round}`).toEqual([204, 409])
        expect(await hasInstanceAdmin()).toBe(true)
      }
    })

    it('deux retraits simultanés des deux seuls administrateurs : un seul passe', async () => {
      const a = await admin('a', true)
      const b = await admin('b', true)

      const results = await Promise.all([
        send(
          context,
          manager,
          'delete',
          `/api/admin/grants/${await bindingOf(a, 'instance-admin')}`,
        ),
        send(
          context,
          manager,
          'delete',
          `/api/admin/grants/${await bindingOf(b, 'instance-admin')}`,
        ),
      ])

      expect(results.map((r) => r.status).sort()).toEqual([204, 409])
      expect(await hasInstanceAdmin()).toBe(true)
    })
  })
})
