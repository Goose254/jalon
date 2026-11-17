import type { Response } from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@members.example.test'
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('projets : membres', () => {
  let context: AccountsContext
  let owner: Person
  let projectId: string

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const created = await send(context, owner, 'post', '/api/projects', {
      key: 'MBA',
      name: 'Alpha',
    })
    projectId = created.body.id
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['MBA', 'MBB'])
    await flushTestValkey(context.valkey.client)
  })

  const members = (who: Person = owner, id: string = projectId): Promise<Response> =>
    send(context, who, 'get', `/api/projects/${id}/members`)
  const add = (body: object, who: Person = owner): ReturnType<typeof send> =>
    send(context, who, 'post', `/api/projects/${projectId}/members`, body)

  it('liste les comptes et les groupes avec leur rôle, sans adresse', async () => {
    const user = await person(context, `user${SUFFIX}`)
    const group = await context.prisma.group.create({ data: { name: 'suite-equipe' } })
    await add({ principalType: 'user', principalId: user.id, role: 'project-member' })
    await add({ principalType: 'group', principalId: group.id, role: 'project-viewer' })

    const list = await members()

    expect(list.status).toBe(200)
    expect(list.body.members).toHaveLength(3)
    expect(
      list.body.members.find((m: { principalId: string }) => m.principalId === user.id),
    ).toMatchObject({
      principalType: 'user',
      name: 'user',
      active: true,
      email: null,
      memberCount: null,
      selfGranted: false,
      role: { slug: 'project-member', isSystem: true },
    })
    expect(
      list.body.members.find((m: { principalType: string }) => m.principalType === 'group'),
    ).toMatchObject({
      name: 'suite-equipe',
      memberCount: 0,
      role: { slug: 'project-viewer' },
    })
    expect(list.text).not.toContain(SUFFIX)
  })

  it('accorde un rôle par identifiant stable ou par identifiant, et refuse les doublons', async () => {
    const user = await person(context, `user${SUFFIX}`)
    const custom = await context.prisma.role.create({
      data: {
        slug: 'custom-suite1',
        name: 'Suite lecteur',
        scope: 'project',
        keys: ['project.read'],
      },
    })

    const bySlug = await add({
      principalType: 'user',
      principalId: user.id,
      role: 'project-member',
    })
    const byId = await add({ principalType: 'user', principalId: user.id, role: custom.id })
    const again = await add({ principalType: 'user', principalId: user.id, role: 'project-member' })

    expect([bySlug.status, byId.status, again.status]).toEqual([201, 201, 409])
    expect(again.body).toMatchObject({ reason: 'already_granted' })
    expect(byId.body.role).toMatchObject({ id: custom.id, isSystem: false })
  })

  it('refuse un rôle inconnu ou d’instance, un compte inconnu, et un compte invité ou désactivé', async () => {
    const invited = await person(context, `invited${SUFFIX}`, 'invited')
    const off = await person(context, `off${SUFFIX}`, 'deactivated')
    const user = await person(context, `user${SUFFIX}`)

    const results = await Promise.all([
      add({ principalType: 'user', principalId: user.id, role: 'instance-admin' }),
      add({ principalType: 'user', principalId: user.id, role: 'nope' }),
      add({ principalType: 'user', principalId: UNKNOWN, role: 'project-member' }),
      add({ principalType: 'group', principalId: UNKNOWN, role: 'project-member' }),
      add({ principalType: 'user', principalId: invited.id, role: 'project-member' }),
      add({ principalType: 'user', principalId: off.id, role: 'project-member' }),
    ])

    expect(results.map((r) => r.status)).toEqual([400, 400, 400, 400, 409, 409])
    expect(results[4]?.body).toMatchObject({ reason: 'inactive_user' })
    expect(await context.prisma.roleBinding.count({ where: { scopeId: projectId } })).toBe(1)
  })

  it('un accord prend effet et se retire à la validation de la requête (le cache est invalidé)', async () => {
    const user = await person(context, `user${SUFFIX}`)
    expect((await members(user)).status).toBe(404)

    const granted = await add({
      principalType: 'user',
      principalId: user.id,
      role: 'project-viewer',
    })
    const visible = await members(user)
    const removed = await send(
      context,
      owner,
      'delete',
      `/api/projects/${projectId}/members/${granted.body.id}`,
    )

    expect([visible.status, removed.status]).toEqual([200, 204])
    expect((await members(user)).status).toBe(404)
  })

  it('change le rôle d’un accord et journalise avant et après', async () => {
    const user = await person(context, `user${SUFFIX}`)
    const granted = await add({
      principalType: 'user',
      principalId: user.id,
      role: 'project-viewer',
    })
    const path = `/api/projects/${projectId}/members/${granted.body.id}`

    const changed = await send(context, owner, 'patch', path, { role: 'project-lead' })

    expect(changed.status).toBe(200)
    expect(changed.body.role.slug).toBe('project-lead')
    const event = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'project.member_change', targetId: projectId },
    })
    expect(event.data).toMatchObject({
      from: 'project-viewer',
      to: 'project-lead',
      principalId: user.id,
    })
    expect((await send(context, owner, 'patch', path, { role: 'instance-admin' })).status).toBe(400)
    expect((await send(context, owner, 'patch', path, {})).status).toBe(400)
  })

  it("un accord d'un autre projet ou inconnu est un 404, au changement comme au retrait", async () => {
    const other = await send(context, owner, 'post', '/api/projects', { key: 'MBB', name: 'Beta' })
    const otherMembers = await members(owner, other.body.id)
    const foreign = otherMembers.body.members[0].id

    const results = await Promise.all([
      send(context, owner, 'patch', `/api/projects/${projectId}/members/${foreign}`, {
        role: 'project-viewer',
      }),
      send(context, owner, 'delete', `/api/projects/${projectId}/members/${foreign}`),
      send(context, owner, 'delete', `/api/projects/${projectId}/members/${UNKNOWN}`),
      send(context, owner, 'delete', `/api/projects/${projectId}/members/pas-un-id`),
    ])

    expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404])
    expect(await context.prisma.roleBinding.count({ where: { scopeId: other.body.id } })).toBe(1)
  })

  it('un compte désactivé garde ses accords mais ne tient rien', async () => {
    const user = await person(context, `user${SUFFIX}`)
    await add({ principalType: 'user', principalId: user.id, role: 'project-member' })
    await context.prisma.user.update({ where: { id: user.id }, data: { status: 'deactivated' } })

    const list = await members()

    expect(
      list.body.members.find((m: { principalId: string }) => m.principalId === user.id),
    ).toMatchObject({
      active: false,
    })
    expect((await members(user)).status).toBe(401)
  })

  it('liste les rôles de projet accordables avec leurs clés, et ce que l’appelant peut en accorder', async () => {
    const manager = await person(context, `manager${SUFFIX}`)
    const custom = await context.prisma.role.create({
      data: {
        slug: 'custom-suite2',
        name: 'Suite gestion',
        scope: 'project',
        keys: ['project.read', 'page.read', 'project.members.manage'],
      },
    })
    await add({ principalType: 'user', principalId: manager.id, role: custom.id })

    const asOwner = await send(context, owner, 'get', `/api/projects/${projectId}/roles`)
    const asManager = await send(context, manager, 'get', `/api/projects/${projectId}/roles`)

    const slugs = asOwner.body.roles.map((r: { slug: string }) => r.slug)
    expect(slugs).toEqual(
      expect.arrayContaining([
        'project-viewer',
        'project-member',
        'project-lead',
        'project-admin',
        'custom-suite2',
      ]),
    )
    expect(slugs).not.toContain('instance-admin')
    expect(asOwner.body.roles.every((r: { grantable: boolean }) => r.grantable)).toBe(true)
    const byManager = Object.fromEntries(
      asManager.body.roles.map((r: { slug: string; grantable: boolean }) => [r.slug, r.grantable]),
    )
    expect(byManager).toMatchObject({
      'project-viewer': true,
      'custom-suite2': true,
      'project-member': false,
      'project-admin': false,
    })
    expect(
      asOwner.body.roles.find((r: { slug: string }) => r.slug === 'project-viewer').keys,
    ).toEqual(['project.read', 'page.read'])
  })

  it('ouvre les rôles à qui gère le workflow, et les refuse à un lecteur sans clé de gestion', async () => {
    const custom = await context.prisma.role.create({
      data: {
        slug: 'custom-suite3',
        name: 'Suite workflow',
        scope: 'project',
        keys: ['project.read', 'page.read', 'project.workflow.manage'],
      },
    })
    const workflow = await person(context, `workflow${SUFFIX}`)
    const viewer = await person(context, `viewer${SUFFIX}`)
    await add({ principalType: 'user', principalId: workflow.id, role: custom.id })
    await add({ principalType: 'user', principalId: viewer.id, role: 'project-viewer' })
    const path = `/api/projects/${projectId}/roles`

    const asWorkflow = await send(context, workflow, 'get', path)
    const asViewer = await send(context, viewer, 'get', path)

    expect(asWorkflow.status).toBe(200)
    expect(asViewer.status).toBe(403)
    const bySlug = Object.fromEntries(
      asWorkflow.body.roles.map((r: { slug: string; grantable: boolean }) => [r.slug, r.grantable]),
    )
    expect(bySlug).toMatchObject({
      'project-viewer': true,
      'custom-suite3': true,
      'project-member': false,
    })
  })
})
