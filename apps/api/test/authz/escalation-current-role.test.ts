import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole, grantSpaceRole } from '../support/authz.js'
import { newSpace, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@escurrent.example.test'

describe("changer ou retirer un accord exige de tenir le rôle actuel de l'accord", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeSpaces(context, ['ESCS'])
    await purgePeople(context, SUFFIX, ['ESCP'])
    await flushTestValkey(context.valkey.client)
  })

  it('projet : un gestionnaire de membres ne retire ni ne rétrograde un administrateur', async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const created = await send(context, admin, 'post', '/api/projects', {
      key: 'ESCP',
      name: 'Projet',
    })
    const projectId = created.body.id as string
    const manager = await person(context, `manager${SUFFIX}`)
    const lead = await person(context, `lead${SUFFIX}`)
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-escmgr',
        name: 'Suite gestion membres',
        scope: 'project',
        keys: ['project.read', 'page.read', 'project.members.manage'],
      },
    })
    await grantRole(context.prisma, { type: 'user', id: manager.id }, role.slug, projectId)
    await grantRole(context.prisma, { type: 'user', id: lead.id }, 'project-lead', projectId)
    await context.app.get(AuthzService).bumpVersion()
    const path = `/api/projects/${projectId}/members`
    const members = await send(context, manager, 'get', path)
    const leadBinding = members.body.members.find(
      (member: { principalId: string }) => member.principalId === lead.id,
    )

    const demoted = await send(context, manager, 'patch', `${path}/${leadBinding.id}`, {
      role: 'project-viewer',
    })
    const removed = await send(context, manager, 'delete', `${path}/${leadBinding.id}`)

    expect([demoted.status, removed.status]).toEqual([403, 403])
    expect(
      await context.prisma.roleBinding.count({
        where: { principalId: lead.id, role: { slug: 'project-lead' } },
      }),
    ).toBe(1)
    const own = members.body.members.find(
      (member: { principalId: string }) => member.principalId === manager.id,
    )
    expect((await send(context, manager, 'delete', `${path}/${own.id}`)).status).toBe(204)
  })

  it('espace : un gestionnaire de membres ne retire ni ne rétrograde un administrateur', async () => {
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const space = await newSpace(context, 'ESCS', owner)
    const manager = await person(context, `smanager${SUFFIX}`)
    const member = await person(context, `smember${SUFFIX}`)
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-escsmgr',
        name: 'Suite gestion espace',
        scope: 'space',
        keys: ['page.read', 'space.members.manage'],
      },
    })
    await grantSpaceRole(context.prisma, { type: 'user', id: manager.id }, role.slug, space.id)
    await grantSpaceRole(context.prisma, { type: 'user', id: member.id }, 'space-member', space.id)
    await context.app.get(AuthzService).bumpVersion()
    const path = `/api/spaces/${space.id}/members`
    const members = await send(context, manager, 'get', path)
    const find = (id: string) =>
      members.body.members.find((entry: { principalId: string }) => entry.principalId === id)

    const demotedOwner = await send(context, manager, 'patch', `${path}/${find(owner.id).id}`, {
      role: 'space-viewer',
    })
    const removedOwner = await send(context, manager, 'delete', `${path}/${find(owner.id).id}`)
    const removedMember = await send(context, manager, 'delete', `${path}/${find(member.id).id}`)

    expect([demotedOwner.status, removedOwner.status]).toEqual([403, 403])
    expect(removedMember.status).toBe(403)
    expect(
      await context.prisma.roleBinding.count({
        where: { scopeId: space.id, role: { slug: 'space-admin' } },
      }),
    ).toBe(1)
  })
})
