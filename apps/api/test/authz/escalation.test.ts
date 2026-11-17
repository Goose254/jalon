import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@escalation.example.test'

describe("pas d'escalade de privilèges : on n'accorde, ne change et ne définit que ce qu'on tient", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['ESA'])
    await flushTestValkey(context.valkey.client)
  })

  /** Compte qui ne tient que ces clés d'instance, par un rôle personnalisé. */
  const instanceHolder = async (name: string, keys: string[]): Promise<Person> => {
    const role = await context.prisma.role.create({
      data: { slug: `custom-${name}`, name: `Suite ${name}`, scope: 'instance', keys },
    })
    const who = await person(context, `${name}${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: who.id }, role.slug)

    return who
  }

  const adminOf = async (): Promise<{ admin: Person; projectId: string }> => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const created = await send(context, admin, 'post', '/api/projects', { key: 'ESA', name: 'E' })

    return { admin, projectId: created.body.id }
  }

  describe('membres de projet', () => {
    it("un gestionnaire de membres n'accorde que des rôles dont il tient toutes les clés", async () => {
      const { admin, projectId } = await adminOf()
      const manager = await person(context, `manager${SUFFIX}`)
      const target = await person(context, `target${SUFFIX}`)
      const role = await context.prisma.role.create({
        data: {
          slug: 'custom-esmgr',
          name: 'Suite gestion',
          scope: 'project',
          keys: ['project.read', 'page.read', 'project.members.manage'],
        },
      })
      const path = `/api/projects/${projectId}/members`
      await send(context, admin, 'post', path, {
        principalType: 'user',
        principalId: manager.id,
        role: role.id,
      })
      const grant = (slug: string): ReturnType<typeof send> =>
        send(context, manager, 'post', path, {
          principalType: 'user',
          principalId: target.id,
          role: slug,
        })

      const viewer = await grant('project-viewer')
      const member = await grant('project-member')
      const administrator = await grant('project-admin')
      const own = await grant(role.id)

      expect([viewer.status, member.status, administrator.status, own.status]).toEqual([
        201, 403, 403, 201,
      ])
    })

    it('changer un accord vers un rôle plus fort est refusé, même pour son propre accord', async () => {
      const { admin, projectId } = await adminOf()
      const manager = await person(context, `manager${SUFFIX}`)
      const path = `/api/projects/${projectId}/members`
      const role = await context.prisma.role.create({
        data: {
          slug: 'custom-esmgr2',
          name: 'Suite gestion 2',
          scope: 'project',
          keys: ['project.read', 'page.read', 'project.members.manage'],
        },
      })
      const own = await send(context, admin, 'post', path, {
        principalType: 'user',
        principalId: manager.id,
        role: role.id,
      })

      const up = await send(context, manager, 'patch', `${path}/${own.body.id}`, {
        role: 'project-admin',
      })
      const down = await send(context, manager, 'patch', `${path}/${own.body.id}`, {
        role: 'project-viewer',
      })

      expect([up.status, down.status]).toEqual([403, 200])
      expect(
        await context.prisma.roleBinding.count({
          where: { principalId: manager.id, role: { slug: 'project-admin' } },
        }),
      ).toBe(0)
    })

    it("un administrateur de projet ne peut ni accorder un rôle d'instance ni gérer un autre projet", async () => {
      const { projectId } = await adminOf()
      const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
      const target = await person(context, `target${SUFFIX}`)
      const own = await send(context, owner, 'post', '/api/projects', { key: 'ESB', name: 'B' })

      const instanceRole = await send(
        context,
        owner,
        'post',
        `/api/projects/${own.body.id}/members`,
        {
          principalType: 'user',
          principalId: target.id,
          role: 'instance-admin',
        },
      )
      const instanceGrant = await send(context, owner, 'post', '/api/admin/grants', {
        principalType: 'user',
        principalId: target.id,
        role: 'instance-admin',
      })
      const foreign = await send(context, owner, 'post', `/api/projects/${projectId}/members`, {
        principalType: 'user',
        principalId: target.id,
        role: 'project-viewer',
      })

      expect([instanceRole.status, instanceGrant.status, foreign.status]).toEqual([400, 403, 404])
      await context.prisma.project.deleteMany({ where: { key: 'ESB' } })
    })
  })

  describe("accords d'instance", () => {
    it("un gestionnaire de rôles n'accorde que les rôles d'instance dont il tient les clés", async () => {
      const manager = await instanceHolder('rolesmgr', ['instance.roles.manage'])
      const target = await person(context, `target${SUFFIX}`)
      const own = await context.prisma.role.create({
        data: {
          slug: 'custom-same',
          name: 'Suite même',
          scope: 'instance',
          keys: ['instance.roles.manage'],
        },
      })
      const grant = (role: string): ReturnType<typeof send> =>
        send(context, manager, 'post', '/api/admin/grants', {
          principalType: 'user',
          principalId: target.id,
          role,
        })

      const admin = await grant('instance-admin')
      const creator = await grant('project-creator')
      const same = await grant(own.id)

      expect([admin.status, creator.status, same.status]).toEqual([403, 403, 201])
      expect(await context.prisma.roleBinding.count({ where: { principalId: target.id } })).toBe(1)
    })
  })

  describe('rôles personnalisés', () => {
    it('créer un rôle exige toutes ses clés, par copie comme par liste', async () => {
      const manager = await instanceHolder('definer', [
        'instance.roles.manage',
        'instance.audit.read',
      ])
      const create = (body: object): ReturnType<typeof send> =>
        send(context, manager, 'post', '/api/admin/roles', body)

      const held = await create({
        name: 'Suite ok',
        scope: 'instance',
        keys: ['instance.audit.read'],
      })
      const more = await create({
        name: 'Suite trop',
        scope: 'instance',
        keys: ['instance.audit.read', 'instance.users.manage'],
      })
      const copied = await create({ name: 'Suite copie', copyFrom: 'instance-admin' })
      const project = await create({
        name: 'Suite projet',
        scope: 'project',
        keys: ['project.read'],
      })

      expect([held.status, more.status, copied.status, project.status]).toEqual([
        201, 403, 403, 403,
      ])
    })

    it("un administrateur des projets de l'instance peut définir un rôle de projet", async () => {
      const { admin } = await adminOf()
      const projectRole = await send(context, admin, 'post', '/api/admin/roles', {
        name: 'Suite lecteur',
        scope: 'project',
        keys: ['project.read', 'project.archive'],
      })

      expect(projectRole.status).toBe(201)
      expect(projectRole.body).toMatchObject({ scope: 'project', isSystem: false, grantCount: 0 })
    })

    it('ajouter une clé exige de la tenir ; en retirer reste permis', async () => {
      const manager = await instanceHolder('editor', [
        'instance.roles.manage',
        'instance.audit.read',
      ])
      const created = await send(context, manager, 'post', '/api/admin/roles', {
        name: 'Suite édité',
        scope: 'instance',
        keys: ['instance.audit.read'],
      })
      const path = `/api/admin/roles/${created.body.id}`

      const addHeld = await send(context, manager, 'patch', path, {
        keys: ['instance.audit.read', 'instance.roles.manage'],
      })
      const addOther = await send(context, manager, 'patch', path, {
        keys: ['instance.audit.read', 'instance.roles.manage', 'instance.users.manage'],
      })
      const remove = await send(context, manager, 'patch', path, { keys: [] })

      expect([addHeld.status, addOther.status, remove.status]).toEqual([200, 403, 200])
      expect(remove.body.keys).toEqual([])
    })
  })

  describe('groupes', () => {
    it('entrer dans un groupe qui porte un rôle exige de tenir les clés de ce rôle', async () => {
      const manager = await instanceHolder('groupsmgr', ['instance.groups.manage'])
      const target = await person(context, `target${SUFFIX}`)
      const group = await context.prisma.group.create({ data: { name: 'suite-admins' } })
      const plain = await context.prisma.group.create({ data: { name: 'suite-plain' } })
      await grantRole(context.prisma, { type: 'group', id: group.id }, 'instance-admin')

      const strong = await send(context, manager, 'post', `/api/admin/groups/${group.id}/members`, {
        userId: target.id,
      })
      const weak = await send(context, manager, 'post', `/api/admin/groups/${plain.id}/members`, {
        userId: target.id,
      })

      expect([strong.status, weak.status]).toEqual([403, 201])
      expect(await context.prisma.groupMember.count({ where: { groupId: group.id } })).toBe(0)
    })
  })
})
