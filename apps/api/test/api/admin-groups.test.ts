import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@admingroups.example.test'

describe('administration : groupes et accords d’instance', () => {
  let context: AccountsContext
  let admin: Person

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['AGA'])
    await flushTestValkey(context.valkey.client)
  })

  const newGroup = (name: string): ReturnType<typeof send> =>
    send(context, admin, 'post', '/api/admin/groups', { name })

  it('crée, liste avec l’effectif, renomme et supprime un groupe ; un nom pris est un 409', async () => {
    const created = await newGroup('suite-un')
    const taken = await newGroup('suite-un')
    const renamed = await send(context, admin, 'patch', `/api/admin/groups/${created.body.id}`, {
      name: 'suite-deux',
    })
    const clash = await newGroup('suite-trois')
    const clashing = await send(context, admin, 'patch', `/api/admin/groups/${clash.body.id}`, {
      name: 'suite-deux',
    })

    const list = await send(context, admin, 'get', '/api/admin/groups')
    const removed = await send(context, admin, 'delete', `/api/admin/groups/${created.body.id}`)

    expect([created.status, taken.status, renamed.status, clashing.status, removed.status]).toEqual(
      [201, 409, 200, 409, 204],
    )
    expect(taken.body).toMatchObject({ reason: 'name_taken' })
    expect(created.body).toEqual({ id: expect.any(String), name: 'suite-un', memberCount: 0 })
    expect(list.body.groups.map((g: { name: string }) => g.name)).toEqual(
      expect.arrayContaining(['suite-deux', 'suite-trois']),
    )
    expect(await context.prisma.group.count({ where: { id: created.body.id } })).toBe(0)
  })

  it('ajoute et retire des membres ; refuse un compte inactif, inconnu ou déjà membre', async () => {
    const group = await newGroup('suite-equipe')
    const path = `/api/admin/groups/${group.body.id}/members`
    const user = await person(context, `user${SUFFIX}`)
    const invited = await person(context, `invited${SUFFIX}`, 'invited')

    const added = await send(context, admin, 'post', path, { userId: user.id })
    const again = await send(context, admin, 'post', path, { userId: user.id })
    const inactive = await send(context, admin, 'post', path, { userId: invited.id })
    const unknown = await send(context, admin, 'post', path, {
      userId: '00000000-0000-7000-8000-000000000009',
    })
    const detail = await send(context, admin, 'get', `/api/admin/groups/${group.body.id}`)
    const removed = await send(context, admin, 'delete', `${path}/${user.id}`)
    const missing = await send(context, admin, 'delete', `${path}/${user.id}`)

    expect([
      added.status,
      again.status,
      inactive.status,
      unknown.status,
      removed.status,
      missing.status,
    ]).toEqual([201, 409, 409, 400, 204, 404])
    expect(inactive.body).toMatchObject({ reason: 'inactive_user' })
    expect(detail.body.members).toEqual([
      {
        id: user.id,
        displayName: 'user',
        email: user.email,
        status: 'active',
        avatar: { kind: 'initials' },
      },
    ])
    expect(detail.body.group).toMatchObject({ memberCount: 1 })
  })

  it('le détail liste les accords du groupe ; le projet visé n’est nommé qu’à qui peut le voir', async () => {
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const project = await send(context, owner, 'post', '/api/projects', {
      key: 'AGA',
      name: 'Alpha',
    })
    const group = await newGroup('suite-accords')
    await send(context, owner, 'post', `/api/projects/${project.body.id}/members`, {
      principalType: 'group',
      principalId: group.body.id,
      role: 'project-member',
    })
    await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'group',
      principalId: group.body.id,
      role: 'project-creator',
    })
    const groupsOnly = await person(context, `gonly${SUFFIX}`)
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-gonly',
        name: 'Suite groupes',
        scope: 'instance',
        keys: ['instance.groups.manage'],
      },
    })
    await grantRole(context.prisma, { type: 'user', id: groupsOnly.id }, role.slug)
    const path = `/api/admin/groups/${group.body.id}`

    const asAdmin = await send(context, admin, 'get', path)
    const asGroupsOnly = await send(context, groupsOnly, 'get', path)

    const project1 = (
      body: { grants: { role: { slug: string }; project: unknown }[] },
      slug: string,
    ): unknown => body.grants.find((grant) => grant.role.slug === slug)?.project
    expect(project1(asAdmin.body, 'project-member')).toEqual({
      id: project.body.id,
      key: 'AGA',
      name: 'Alpha',
    })
    expect(project1(asGroupsOnly.body, 'project-member')).toBeNull()
    expect(asGroupsOnly.text).not.toContain('AGA')
    expect(
      asGroupsOnly.body.grants.find(
        (g: { role: { slug: string } }) => g.role.slug === 'project-creator',
      ),
    ).toMatchObject({ scope: 'instance', project: null })
  })

  it('accorde et retire un rôle d’instance à un compte ou à un groupe, visible directement et par groupe', async () => {
    const user = await person(context, `user${SUFFIX}`)
    const group = await newGroup('suite-createurs')
    await send(context, admin, 'post', `/api/admin/groups/${group.body.id}/members`, {
      userId: user.id,
    })

    const direct = await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: user.id,
      role: 'project-creator',
    })
    const viaGroup = await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'group',
      principalId: group.body.id,
      role: 'project-creator',
    })
    const duplicate = await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: user.id,
      role: 'project-creator',
    })
    const list = await send(context, admin, 'get', '/api/admin/grants')
    const removed = await send(context, admin, 'delete', `/api/admin/grants/${direct.body.id}`)

    expect([direct.status, viaGroup.status, duplicate.status, removed.status]).toEqual([
      201, 201, 409, 204,
    ])
    expect(direct.body).toMatchObject({
      principalType: 'user',
      email: user.email,
      active: true,
      role: { slug: 'project-creator' },
    })
    expect(list.body.grants.find((g: { id: string }) => g.id === viaGroup.body.id)).toMatchObject({
      principalType: 'group',
      name: 'suite-createurs',
      memberCount: 1,
      email: null,
    })
    expect(
      (await send(context, user, 'post', '/api/projects', { key: 'AGA', name: 'Via groupe' }))
        .status,
    ).toBe(201)
  })

  it('refuse un rôle de projet, un compte inactif ou inconnu, et un accord de projet à la route d’instance', async () => {
    const invited = await person(context, `invited${SUFFIX}`, 'invited')
    const off = await person(context, `off${SUFFIX}`, 'deactivated')
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const project = await send(context, owner, 'post', '/api/projects', {
      key: 'AGA',
      name: 'Alpha',
    })
    const projectBinding = (
      await context.prisma.roleBinding.findFirstOrThrow({ where: { scopeId: project.body.id } })
    ).id
    const grant = (principalId: string, role: string): ReturnType<typeof send> =>
      send(context, admin, 'post', '/api/admin/grants', {
        principalType: 'user',
        principalId,
        role,
      })

    const results = await Promise.all([
      grant(owner.id, 'project-viewer'),
      grant(invited.id, 'project-creator'),
      grant(off.id, 'project-creator'),
      grant('00000000-0000-7000-8000-000000000009', 'project-creator'),
      send(context, admin, 'delete', `/api/admin/grants/${projectBinding}`),
    ])

    expect(results.map((r) => r.status)).toEqual([400, 409, 409, 400, 404])
    expect(await context.prisma.roleBinding.count({ where: { id: projectBinding } })).toBe(1)
  })

  it('un compte désactivé garde ses accords mais ne tient rien', async () => {
    const user = await person(context, `user${SUFFIX}`)
    await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: user.id,
      role: 'project-creator',
    })
    await context.prisma.user.update({ where: { id: user.id }, data: { status: 'deactivated' } })

    const list = await send(context, admin, 'get', '/api/admin/grants')

    expect(
      list.body.grants.find((g: { principalId: string }) => g.principalId === user.id),
    ).toMatchObject({ active: false })
    expect(await context.prisma.roleBinding.count({ where: { principalId: user.id } })).toBe(1)
    expect((await send(context, user, 'get', '/api/projects')).status).toBe(401)
  })
})
