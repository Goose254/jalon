import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@adminprojects.example.test'
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('administration : vue des projets et accord à soi-même', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, ['ADA', 'ADB'])
    await flushTestValkey(context.valkey.client)
  })

  it("liste tous les projets avec clé, nom, responsable, effectif et archivage, et rien d'autre", async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const a = await send(context, owner, 'post', '/api/projects', {
      key: 'ADA',
      name: 'Alpha',
      description: 'secret',
      category: 'Cat',
    })
    await send(context, owner, 'post', '/api/projects', { key: 'ADB', name: 'Beta' })
    const member = await person(context, `member${SUFFIX}`)
    await send(context, owner, 'post', `/api/projects/${a.body.id}/members`, {
      principalType: 'user',
      principalId: member.id,
      role: 'project-member',
    })
    await send(context, owner, 'post', `/api/projects/${a.body.id}/archive`)

    const list = await send(context, admin, 'get', '/api/admin/projects')

    expect(list.status).toBe(200)
    const mine = list.body.projects.filter((p: { key: string }) => ['ADA', 'ADB'].includes(p.key))
    expect(mine).toEqual([
      {
        id: a.body.id,
        key: 'ADA',
        name: 'Alpha',
        lead: { id: owner.id, displayName: 'owner', kind: 'person', avatar: { kind: 'initials' } },
        memberCount: 2,
        archived: true,
      },
      expect.objectContaining({ key: 'ADB', memberCount: 1, archived: false }),
    ])
    expect(Object.keys(mine[0]).sort()).toEqual([
      'archived',
      'id',
      'key',
      'lead',
      'memberCount',
      'name',
    ])
    expect(list.text).not.toContain('secret')
    expect((await send(context, owner, 'get', '/api/admin/projects')).status).toBe(403)
  })

  it("l'accord à soi-même ouvre le projet, est marqué, journalisé, et visible des administrateurs du projet", async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const created = await send(context, owner, 'post', '/api/projects', {
      key: 'ADA',
      name: 'Alpha',
    })
    const base = `/api/projects/${created.body.id}`
    expect((await send(context, admin, 'get', base)).status).toBe(404)

    const grant = await send(
      context,
      admin,
      'post',
      `/api/admin/projects/${created.body.id}/self-grant`,
      { role: 'project-viewer' },
    )
    const read = await send(context, admin, 'get', base)
    const members = await send(context, owner, 'get', `${base}/members`)

    expect(grant.status).toBe(201)
    expect(grant.body).toMatchObject({
      principalId: admin.id,
      selfGranted: true,
      role: { slug: 'project-viewer' },
    })
    expect(read.status).toBe(200)
    expect(
      members.body.members.find((m: { principalId: string }) => m.principalId === admin.id),
    ).toMatchObject({ selfGranted: true })
    expect(
      members.body.members.find((m: { principalId: string }) => m.principalId === owner.id),
    ).toMatchObject({ selfGranted: false })
    const event = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'project.self_grant', targetId: created.body.id },
    })
    expect(event).toMatchObject({ actorId: admin.id })
    expect(event.data).toMatchObject({ role: 'project-viewer' })
  })

  it('refuse un second accord identique, un rôle qui n’est pas de projet, un projet inconnu, et tout autre appelant', async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const owner = await withInstanceRole(context, `owner${SUFFIX}`, 'project-creator')
    const created = await send(context, owner, 'post', '/api/projects', {
      key: 'ADA',
      name: 'Alpha',
    })
    const path = `/api/admin/projects/${created.body.id}/self-grant`

    const first = await send(context, admin, 'post', path, { role: 'project-member' })
    const again = await send(context, admin, 'post', path, { role: 'project-member' })
    const wrong = await send(context, admin, 'post', path, { role: 'instance-admin' })
    const unknown = await send(
      context,
      admin,
      'post',
      `/api/admin/projects/${UNKNOWN}/self-grant`,
      { role: 'project-member' },
    )
    const outsider = await send(context, owner, 'post', path, { role: 'project-member' })

    expect([first.status, again.status, wrong.status, unknown.status, outsider.status]).toEqual([
      201, 409, 400, 404, 403,
    ])
  })
})
