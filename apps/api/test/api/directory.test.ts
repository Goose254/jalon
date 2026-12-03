import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@directory.example.test'

describe('annuaire des comptes', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
  })

  it('renvoie au plus 20 comptes actifs, identité minimale, par nom ou adresse sans casse', async () => {
    const admin = await withInstanceRole(context, `zadmin${SUFFIX}`, 'instance-admin')
    for (let index = 0; index < 22; index += 1) {
      await person(context, `dir${String(index).padStart(2, '0')}${SUFFIX}`)
    }
    await person(context, `dirinvited${SUFFIX}`, 'invited')
    await person(context, `diroff${SUFFIX}`, 'deactivated')

    const many = await send(context, admin, 'get', '/api/directory/users?q=DIR')
    const byAddress = await send(context, admin, 'get', `/api/directory/users?q=zadmin@directory`)
    const none = await send(context, admin, 'get', '/api/directory/users')

    expect(many.body.users).toHaveLength(20)
    expect(Object.keys(many.body.users[0]).sort()).toEqual([
      'avatar',
      'displayName',
      'email',
      'id',
      'jobTitle',
    ])
    expect(many.text).not.toMatch(/invited|diroff/)
    expect(byAddress.body.users).toEqual([
      {
        id: admin.id,
        displayName: 'zadmin',
        email: admin.email,
        jobTitle: null,
        avatar: { kind: 'initials' },
      },
    ])
    expect(none.body).toEqual({ users: [] })
    await context.prisma.user.update({
      where: { id: admin.id },
      data: { jobTitle: 'Chef de projet' },
    })
    expect(
      (await send(context, admin, 'get', `/api/directory/users?q=zadmin@directory`)).body.users[0]
        .jobTitle,
    ).toBe('Chef de projet')
    expect((await send(context, admin, 'get', '/api/directory/users?q=')).status).toBe(400)
  })

  it('cherche les groupes par nom, au plus 20, avec leur effectif', async () => {
    const admin = await withInstanceRole(context, `zadmin${SUFFIX}`, 'instance-admin')
    const names = Array.from(
      { length: 22 },
      (_, index) => `Dirgrp ${String(index).padStart(2, '0')}`,
    )
    await context.prisma.group.createMany({ data: names.map((name) => ({ name })) })
    const member = await person(context, `member${SUFFIX}`)
    const first = await context.prisma.group.findFirstOrThrow({ where: { name: names[0] } })
    await context.prisma.groupMember.create({ data: { groupId: first.id, userId: member.id } })

    const many = await send(context, admin, 'get', '/api/directory/groups?q=DIRGRP')
    const one = await send(context, admin, 'get', '/api/directory/groups?q=dirgrp 00')
    const none = await send(context, admin, 'get', '/api/directory/groups')

    expect(many.body.groups).toHaveLength(20)
    expect(Object.keys(many.body.groups[0]).sort()).toEqual(['id', 'memberCount', 'name'])
    expect(one.body.groups).toEqual([{ id: first.id, name: names[0], memberCount: 1 }])
    expect(none.body).toEqual({ groups: [] })
    expect((await send(context, admin, 'get', '/api/directory/groups?q=')).status).toBe(400)
    await context.prisma.group.deleteMany({ where: { name: { in: names } } })
  })

  it('refuse la liste des groupes à qui ne peut pas lister les comptes', async () => {
    const plain = await person(context, `plain${SUFFIX}`)
    const creator = await withInstanceRole(context, `creator${SUFFIX}`, 'project-creator')

    const statuses = await Promise.all(
      [plain, creator].map(
        async (who) => (await send(context, who, 'get', '/api/directory/groups?q=a')).status,
      ),
    )

    expect(statuses).toEqual([403, 200])
  })

  it('est réservé aux comptes qui détiennent une clé qui en a besoin : un compte sans accord reçoit 403', async () => {
    const plain = await person(context, `plain${SUFFIX}`)
    const creator = await withInstanceRole(context, `creator${SUFFIX}`, 'project-creator')
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const project = await send(context, owner, 'post', '/api/projects', { key: 'DRA', name: 'A' })
    const viewer = await person(context, `viewer${SUFFIX}`)
    await send(context, owner, 'post', `/api/projects/${project.body.id}/members`, {
      principalType: 'user',
      principalId: viewer.id,
      role: 'project-viewer',
    })
    const manager = await person(context, `manager${SUFFIX}`)
    await send(context, owner, 'post', `/api/projects/${project.body.id}/members`, {
      principalType: 'user',
      principalId: manager.id,
      role: 'project-admin',
    })

    const statuses = await Promise.all(
      [plain, viewer, creator, manager].map(
        async (who) => (await send(context, who, 'get', '/api/directory/users?q=a')).status,
      ),
    )

    expect(statuses).toEqual([403, 403, 200, 200])
    await context.prisma.project.deleteMany({ where: { key: 'DRA' } })
  })
})
