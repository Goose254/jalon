import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantSpaceRole } from '../support/authz.js'
import { joinSpace, newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@spaceholders.example.test'
const KEY = 'SHD'

describe("espaces : pas d'escalade et un dernier administrateur toujours en place", () => {
  let context: AccountsContext
  let owner: Person
  let spaceId: string

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeSpaces(context, [KEY])
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
  })

  const setup = async (): Promise<void> => {
    owner = await person(context, `owner${SUFFIX}`)
    spaceId = (await newSpace(context, KEY, owner)).id
  }

  const members = `/members`
  const path = (suffix = ''): string => `/api/spaces/${spaceId}${suffix}`

  const bindingOf = async (who: Person): Promise<string> =>
    (
      await context.prisma.roleBinding.findFirstOrThrow({
        where: { principalId: who.id, scopeType: 'space', scopeId: spaceId },
      })
    ).id

  it("un gestionnaire de membres n'accorde que des rôles dont il tient toutes les clés", async () => {
    await setup()
    const manager = await person(context, `manager${SUFFIX}`)
    const target = await person(context, `target${SUFFIX}`)
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-shmgr',
        name: 'Suite gestion espace',
        scope: 'space',
        keys: ['page.read', 'space.members.manage'],
      },
    })
    await send(context, owner, 'post', path(members), {
      principalType: 'user',
      principalId: manager.id,
      role: role.id,
    })
    const grant = (slug: string): ReturnType<typeof send> =>
      send(context, manager, 'post', path(members), {
        principalType: 'user',
        principalId: target.id,
        role: slug,
      })

    const viewer = await grant('space-viewer')
    const writer = await grant('space-member')
    const administrator = await grant('space-admin')
    const own = await grant(role.id)

    expect([viewer.status, writer.status, administrator.status, own.status]).toEqual([
      201, 403, 403, 201,
    ])
  })

  it("un rôle de projet n'est pas un rôle d'espace, et inversement", async () => {
    await setup()
    const target = await person(context, `target${SUFFIX}`)
    const projectRole = await send(context, owner, 'post', path(members), {
      principalType: 'user',
      principalId: target.id,
      role: 'project-viewer',
    })

    expect(projectRole.status).toBe(400)
  })

  it("on ne définit pas un rôle d'espace avec des clés qu'on ne tient pas", async () => {
    await setup()
    const manager = await person(context, `manager${SUFFIX}`)
    const editor = await context.prisma.role.create({
      data: {
        slug: 'custom-sheditor',
        name: 'Suite rôles',
        scope: 'instance',
        keys: ['instance.roles.manage'],
      },
    })
    await grantSpaceRole(context.prisma, { type: 'user', id: manager.id }, 'space-viewer', spaceId)
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'user',
        principalId: manager.id,
        roleId: editor.id,
        scopeType: 'instance',
      },
    })

    const created = await send(context, manager, 'post', '/api/admin/roles', {
      name: 'Suite espace',
      scope: 'space',
      keys: ['page.read', 'page.restrict'],
    })

    expect(created.status).toBe(403)
  })

  it("le dernier space-admin ne peut être ni retiré ni rétrogradé, tant qu'aucun autre ne reste", async () => {
    await setup()
    const binding = await bindingOf(owner)

    const downgrade = await send(context, owner, 'patch', path(`${members}/${binding}`), {
      role: 'space-viewer',
    })
    const remove = await send(context, owner, 'delete', path(`${members}/${binding}`))

    expect([downgrade.status, remove.status]).toEqual([409, 409])
    expect(remove.body).toMatchObject({ reason: 'last_admin' })
  })

  it('avec un second administrateur, le premier peut partir, puis le dernier est protégé', async () => {
    await setup()
    const second = await person(context, `second${SUFFIX}`)
    await joinSpace(context, second, 'space-admin', spaceId)

    const removed = await send(
      context,
      second,
      'delete',
      path(`${members}/${await bindingOf(owner)}`),
    )
    const last = await send(
      context,
      second,
      'delete',
      path(`${members}/${await bindingOf(second)}`),
    )

    expect([removed.status, last.status]).toEqual([204, 409])
  })

  it('un administrateur par groupe compte : supprimer le groupe ou en retirer le dernier membre actif est refusé', async () => {
    await setup()
    const viaGroup = await person(context, `via${SUFFIX}`)
    const group = await context.prisma.group.create({ data: { name: 'suite-space-admins' } })
    await context.prisma.groupMember.create({ data: { groupId: group.id, userId: viaGroup.id } })
    await grantSpaceRole(context.prisma, { type: 'group', id: group.id }, 'space-admin', spaceId)
    const root = await person(context, `root${SUFFIX}`)
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'user',
        principalId: root.id,
        scopeType: 'instance',
        roleId: (await context.prisma.role.findUniqueOrThrow({ where: { slug: 'instance-admin' } }))
          .id,
      },
    })

    // Le propriétaire part : le groupe porte alors le dernier administrateur.
    const dropOwner = await send(
      context,
      viaGroup,
      'delete',
      path(`${members}/${await bindingOf(owner)}`),
    )
    const dropMember = await send(
      context,
      root,
      'delete',
      `/api/admin/groups/${group.id}/members/${viaGroup.id}`,
    )
    const dropGroup = await send(context, root, 'delete', `/api/admin/groups/${group.id}`)

    expect([dropOwner.status, dropMember.status, dropGroup.status]).toEqual([204, 409, 409])
    expect(dropGroup.body).toMatchObject({ reason: 'last_admin' })
    expect(await context.prisma.group.count({ where: { id: group.id } })).toBe(1)
  })

  it("entrer dans un groupe qui porte un rôle d'espace exige de tenir les clés de ce rôle sur l'espace", async () => {
    await setup()
    const manager = await person(context, `manager${SUFFIX}`)
    const target = await person(context, `target${SUFFIX}`)
    const groupAdmin = await person(context, `gadmin${SUFFIX}`)
    const group = await context.prisma.group.create({ data: { name: 'suite-space-writers' } })
    await grantSpaceRole(context.prisma, { type: 'group', id: group.id }, 'space-member', spaceId)
    await grantSpaceRole(context.prisma, { type: 'user', id: manager.id }, 'space-viewer', spaceId)
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'user',
        principalId: groupAdmin.id,
        scopeType: 'instance',
        roleId: (await context.prisma.role.findUniqueOrThrow({ where: { slug: 'instance-admin' } }))
          .id,
      },
    })
    await joinSpace(context, groupAdmin, 'space-admin', spaceId)
    await context.valkey.client.incr('jalon:authz:version')

    const refused = await send(context, manager, 'post', `/api/admin/groups/${group.id}/members`, {
      userId: target.id,
    })
    const allowed = await send(
      context,
      groupAdmin,
      'post',
      `/api/admin/groups/${group.id}/members`,
      {
        userId: target.id,
      },
    )

    expect(refused.status).toBe(403)
    expect(allowed.status).toBe(201)
  })

  it('deux retraits simultanés des deux seuls administrateurs : un seul passe', async () => {
    await setup()
    const second = await person(context, `second${SUFFIX}`)
    await joinSpace(context, second, 'space-admin', spaceId)
    const ownerBinding = await bindingOf(owner)
    const secondBinding = await bindingOf(second)

    const results = await Promise.all([
      send(context, owner, 'delete', path(`${members}/${ownerBinding}`)),
      send(context, second, 'delete', path(`${members}/${secondBinding}`)),
    ])

    expect(results.map((response) => response.status).sort()).toEqual([204, 409])
    expect(
      await context.prisma.roleBinding.count({
        where: { scopeType: 'space', scopeId: spaceId, role: { slug: 'space-admin' } },
      }),
    ).toBe(1)
  })

  it('les accords sont journalisés : ajout, changement et retrait de membre', async () => {
    await setup()
    const target = await person(context, `target${SUFFIX}`)
    const added = await send(context, owner, 'post', path(members), {
      principalType: 'user',
      principalId: target.id,
      role: 'space-viewer',
    })
    const bindingId = added.body.id as string
    await send(context, owner, 'patch', path(`${members}/${bindingId}`), { role: 'space-member' })
    await send(context, owner, 'delete', path(`${members}/${bindingId}`))

    for (const action of ['space.member_add', 'space.member_change', 'space.member_remove']) {
      expect(
        await context.prisma.auditEvent.count({ where: { action, targetId: spaceId } }),
        action,
      ).toBe(1)
    }
  })
})
