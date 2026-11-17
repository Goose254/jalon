import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@spaces.example.test'
const KEYS = ['SPA', 'SPB', 'SPC']
const PROJECT_KEYS = ['SPP']

describe('espaces : création, lecture, réglages, archivage, base de connaissances', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeSpaces(context, KEYS)
    await purgePeople(context, SUFFIX, PROJECT_KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const creator = () => withInstanceRole(context, `creator${SUFFIX}`, 'space-creator')
  const auditOf = (action: string, targetId: string): Promise<number> =>
    context.prisma.auditEvent.count({ where: { action, targetId } })

  it("crée l'espace et accorde space-admin à son créateur, dans une seule transaction", async () => {
    const who = await creator()

    const created = await send(context, who, 'post', '/api/spaces', {
      key: 'SPA',
      name: 'Alpha',
      description: 'Un espace',
    })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      key: 'SPA',
      name: 'Alpha',
      description: 'Un espace',
      projectId: null,
      archivedAt: null,
    })
    expect(created.body.permissions).toEqual(
      expect.arrayContaining([
        'page.read',
        'page.restrict',
        'space.members.manage',
        'space.settings.manage',
      ]),
    )
    const bindings = await context.prisma.roleBinding.findMany({
      where: { scopeId: created.body.id },
      include: { role: true },
    })
    expect(bindings).toHaveLength(1)
    expect(bindings[0]).toMatchObject({
      principalId: who.id,
      scopeType: 'space',
      grantedById: who.id,
      role: { slug: 'space-admin' },
    })
    expect(await auditOf('space.create', created.body.id)).toBe(1)
  })

  it("la création demande la clé d'instance, une clé bien formée et un corps valide", async () => {
    const plain = await person(context, `plain${SUFFIX}`)
    const who = await creator()

    const refused = await send(context, plain, 'post', '/api/spaces', { key: 'SPA', name: 'A' })
    const badKey = await send(context, who, 'post', '/api/spaces', { key: 'spa', name: 'A' })
    const extra = await send(context, who, 'post', '/api/spaces', {
      key: 'SPA',
      name: 'A',
      projectId: 'x',
    })

    expect([refused.status, badKey.status, extra.status]).toEqual([403, 400, 400])
  })

  it('une clé déjà prise par un espace ou par un projet répond 409 key_taken, sans rien créer', async () => {
    const who = await creator()
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'A' })
    await send(context, admin, 'post', '/api/projects', { key: 'SPP', name: 'Projet' })

    const sameSpace = await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'B' })
    const sameProject = await send(context, who, 'post', '/api/spaces', { key: 'SPP', name: 'B' })
    const projectOverSpace = await send(context, admin, 'post', '/api/projects', {
      key: 'SPA',
      name: 'C',
    })

    expect([sameSpace.status, sameProject.status, projectOverSpace.status]).toEqual([409, 409, 409])
    expect(sameProject.body).toMatchObject({ reason: 'key_taken' })
    expect(await context.prisma.project.count({ where: { key: 'SPA' } })).toBe(0)
    expect(await context.prisma.space.count({ where: { key: { in: ['SPA', 'SPP'] } } })).toBe(2)
  })

  it("la base de connaissances naît avec le projet, porte sa clé, et le projet qui l'archive ou la restaure la suit", async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const project = await send(context, admin, 'post', '/api/projects', {
      key: 'SPP',
      name: 'Projet',
    })
    const projectId = project.body.id as string

    const space = await context.prisma.space.findUniqueOrThrow({ where: { projectId } })
    expect(space).toMatchObject({ key: 'SPP', name: 'Projet', archivedAt: null })
    const listed = await send(context, admin, 'get', '/api/spaces')
    expect(listed.body.spaces).toEqual([
      expect.objectContaining({ id: space.id, key: 'SPP', projectId }),
    ])

    await send(context, admin, 'post', `/api/projects/${projectId}/archive`)
    expect(
      (await context.prisma.space.findUniqueOrThrow({ where: { projectId } })).archivedAt,
    ).not.toBeNull()
    expect((await send(context, admin, 'get', '/api/spaces')).body.spaces).toEqual([])
    expect(
      (await send(context, admin, 'get', '/api/spaces?archived=true')).body.spaces,
    ).toHaveLength(1)

    await send(context, admin, 'post', `/api/projects/${projectId}/restore`)
    expect(
      (await context.prisma.space.findUniqueOrThrow({ where: { projectId } })).archivedAt,
    ).toBeNull()
    await send(context, admin, 'patch', `/api/projects/${projectId}`, { name: 'Renommé' })
    expect((await context.prisma.space.findUniqueOrThrow({ where: { projectId } })).name).toBe(
      'Renommé',
    )
  })

  it("chaque projet existant a sa base de connaissances : aucun projet n'en est dépourvu", async () => {
    const orphans = await context.prisma.project.count({ where: { space: null } })

    expect(orphans).toBe(0)
  })

  it('met à jour les réglages, journalise, et refuse un corps vide ou une clé', async () => {
    const who = await creator()
    const created = await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'A' })
    const id = created.body.id as string

    const updated = await send(context, who, 'patch', `/api/spaces/${id}`, {
      name: 'Autre',
      description: 'Texte',
    })
    const empty = await send(context, who, 'patch', `/api/spaces/${id}`, {})
    const key = await send(context, who, 'patch', `/api/spaces/${id}`, { key: 'SPB' })

    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({ key: 'SPA', name: 'Autre', description: 'Texte' })
    expect([empty.status, key.status]).toEqual([400, 400])
    expect(await auditOf('space.update', id)).toBe(1)
  })

  it("archive et restaure un espace autonome : sans effet ni événement s'il est déjà dans l'état demandé, caché de la liste par défaut", async () => {
    const who = await creator()
    const id = (await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'A' })).body
      .id as string

    const first = await send(context, who, 'post', `/api/spaces/${id}/archive`)
    const again = await send(context, who, 'post', `/api/spaces/${id}/archive`)

    expect([first.status, again.status]).toEqual([200, 200])
    expect(first.body.archivedAt).not.toBeNull()
    expect(await auditOf('space.archive', id)).toBe(1)
    expect((await send(context, who, 'get', '/api/spaces')).body.spaces).toEqual([])
    expect((await send(context, who, 'get', '/api/spaces?archived=all')).body.spaces).toHaveLength(
      1,
    )
    const restored = await send(context, who, 'post', `/api/spaces/${id}/restore`)
    expect(restored.body.archivedAt).toBeNull()
    expect(await auditOf('space.restore', id)).toBe(1)
  })

  it("l'administration liste tous les espaces sans contenu, et l'accord qu'elle donne est marqué et journalisé", async () => {
    const who = await creator()
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const id = (await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'A' })).body
      .id as string
    await newPage(context, id, 'Une page', null, who)

    const list = await send(context, admin, 'get', '/api/admin/spaces')
    const row = list.body.spaces.find((space: { key: string }) => space.key === 'SPA')
    const denied = await send(context, who, 'get', '/api/admin/spaces')
    const grant = await send(context, admin, 'post', `/api/admin/spaces/${id}/self-grant`, {
      role: 'space-admin',
    })
    const twice = await send(context, admin, 'post', `/api/admin/spaces/${id}/self-grant`, {
      role: 'space-admin',
    })
    const wrongScope = await send(context, admin, 'post', `/api/admin/spaces/${id}/self-grant`, {
      role: 'project-admin',
    })

    expect(row).toEqual({
      id,
      key: 'SPA',
      name: 'A',
      projectId: null,
      memberCount: 1,
      pageCount: 1,
      archived: false,
    })
    expect(denied.status).toBe(403)
    expect(grant.status).toBe(201)
    expect(grant.body).toMatchObject({ selfGranted: true, role: { slug: 'space-admin' } })
    expect([twice.status, wrongScope.status]).toEqual([409, 400])
    expect(await auditOf('space.self_grant', id)).toBe(1)
  })

  it("l'accord de soi sur une base de connaissances passe par le projet", async () => {
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const project = await send(context, admin, 'post', '/api/projects', {
      key: 'SPP',
      name: 'Projet',
    })
    const space = await context.prisma.space.findUniqueOrThrow({
      where: { projectId: project.body.id },
    })

    const response = await send(
      context,
      admin,
      'post',
      `/api/admin/spaces/${space.id}/self-grant`,
      { role: 'space-admin' },
    )

    expect(response.status).toBe(400)
  })

  it("les membres d'un espace se listent, se gèrent et s'offrent en rôles accordables", async () => {
    const who = await creator()
    const reader = await person(context, `reader${SUFFIX}`)
    const id = (await send(context, who, 'post', '/api/spaces', { key: 'SPA', name: 'A' })).body
      .id as string
    const added = await send(context, who, 'post', `/api/spaces/${id}/members`, {
      principalType: 'user',
      principalId: reader.id,
      role: 'space-viewer',
    })

    const members = await send(context, reader, 'get', `/api/spaces/${id}/members`)
    const roles = await send(context, who, 'get', `/api/spaces/${id}/roles`)
    const readerRoles = await send(context, reader, 'get', `/api/spaces/${id}/roles`)
    const again = await send(context, who, 'post', `/api/spaces/${id}/members`, {
      principalType: 'user',
      principalId: reader.id,
      role: 'space-viewer',
    })

    expect(added.status).toBe(201)
    expect(members.body.members.map((row: { name: string }) => row.name).sort()).toEqual([
      'creator',
      'reader',
    ])
    expect(roles.body.roles.map((row: { slug: string }) => row.slug)).toEqual(
      expect.arrayContaining(['space-viewer', 'space-member', 'space-admin']),
    )
    expect(roles.body.roles.every((row: { grantable: boolean }) => row.grantable)).toBe(true)
    expect(readerRoles.status).toBe(403)
    expect(again.status).toBe(409)
  })
})
