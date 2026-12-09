import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@projects.example.test'
const KEYS = ['PRA', 'PRB', 'PRC', 'PRD', 'PRX1']

describe('projets : création, lecture, réglages, archivage', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const creator = (): ReturnType<typeof withInstanceRole> =>
    withInstanceRole(context, `creator${SUFFIX}`, 'project-creator')

  const auditOf = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({ where: { action } })

  it('crée le projet et accorde project-admin à son créateur, responsable par défaut, dans une seule transaction', async () => {
    const who = await creator()

    const created = await send(context, who, 'post', '/api/projects', {
      key: 'PRA',
      name: 'Alpha',
      description: 'Un projet',
      category: 'Interne',
    })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      key: 'PRA',
      name: 'Alpha',
      description: 'Un projet',
      category: 'Interne',
      lead: { id: who.id, displayName: 'creator' },
      archivedAt: null,
    })
    expect(created.body.permissions).toEqual(
      expect.arrayContaining(['project.read', 'project.archive', 'project.members.manage']),
    )
    const bindings = await context.prisma.roleBinding.findMany({
      where: { scopeId: created.body.id },
      include: { role: true },
    })
    expect(bindings).toHaveLength(1)
    expect(bindings[0]).toMatchObject({
      principalId: who.id,
      scopeType: 'project',
      role: { slug: 'project-admin' },
      selfGranted: false,
    })
    expect((await send(context, who, 'get', `/api/projects/${created.body.id}`)).status).toBe(200)
  })

  it('la création pose aussi le workflow par défaut et le compteur de tickets', async () => {
    const who = await creator()

    const created = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })

    const where = { projectId: created.body.id as string }
    expect(await context.prisma.issueType.count({ where })).toBe(5)
    expect(await context.prisma.issueType.count({ where: { ...where, isSubtask: true } })).toBe(1)
    expect(await context.prisma.issueStatus.count({ where })).toBe(4)
    expect(
      await context.prisma.workflowTransition.count({ where: { ...where, fromStatusId: null } }),
    ).toBe(4)
    expect(await context.prisma.projectIssueCounter.findUniqueOrThrow({ where })).toMatchObject({
      lastNumber: 0,
    })
  })

  it('un responsable désigné doit être un compte actif', async () => {
    const who = await creator()
    const other = await person(context, `other${SUFFIX}`)
    const invited = await person(context, `invited${SUFFIX}`, 'invited')

    const ok = await send(context, who, 'post', '/api/projects', {
      key: 'PRA',
      name: 'Alpha',
      leadId: other.id,
    })
    const refused = await send(context, who, 'post', '/api/projects', {
      key: 'PRB',
      name: 'Beta',
      leadId: invited.id,
    })

    expect(ok.body.lead.id).toBe(other.id)
    expect(refused.status).toBe(400)
    expect(await context.prisma.project.count({ where: { key: 'PRB' } })).toBe(0)
  })

  it('refuse une clé mal formée, et une clé prise (409) sans créer ni accord ni projet', async () => {
    const who = await creator()

    for (const key of ['A', 'ABCDEFGHIJK', '1AB', 'ab', 'A-B', 'AB CD', 'ÉA']) {
      const response = await send(context, who, 'post', '/api/projects', { key, name: 'X' })
      expect(response.status, key).toBe(400)
    }
    const first = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })
    const second = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Autre' })

    expect(first.status).toBe(201)
    expect(second.status).toBe(409)
    expect(second.body).toMatchObject({ reason: 'key_taken' })
    expect(await context.prisma.project.count({ where: { key: 'PRA' } })).toBe(1)
    expect(
      await context.prisma.roleBinding.count({
        where: { scopeType: 'project', principalId: who.id },
      }),
    ).toBe(1)
  })

  it('deux créations simultanées de la même clé : une seule réussit', async () => {
    const who = await creator()

    const results = await Promise.all(
      [1, 2, 3].map((n) =>
        send(context, who, 'post', '/api/projects', { key: 'PRA', name: `P${n}` }),
      ),
    )

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409])
    expect(await context.prisma.project.count({ where: { key: 'PRA' } })).toBe(1)
  })

  it('un compte sans la clé de création reçoit 403, sans savoir si la clé existe', async () => {
    const who = await person(context, `plain${SUFFIX}`)
    const maker = await creator()
    await send(context, maker, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })

    const taken = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'X' })
    const free = await send(context, who, 'post', '/api/projects', { key: 'PRB', name: 'X' })

    expect([taken.status, free.status]).toEqual([403, 403])
    expect(taken.body).toEqual(free.body)
  })

  it("liste les projets lisibles avec les clés de l'appelant, filtre sur l'archivage", async () => {
    const who = await creator()
    const a = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })
    await send(context, who, 'post', '/api/projects', { key: 'PRB', name: 'Beta' })
    await send(context, who, 'post', `/api/projects/${a.body.id}/archive`)

    const live = await send(context, who, 'get', '/api/projects')
    const archived = await send(context, who, 'get', '/api/projects?archived=true')
    const all = await send(context, who, 'get', '/api/projects?archived=all')

    expect(live.body.projects.map((p: { key: string }) => p.key)).toEqual(['PRB'])
    expect(archived.body.projects.map((p: { key: string }) => p.key)).toEqual(['PRA'])
    expect(all.body.projects).toHaveLength(2)
    expect(live.body.projects[0].permissions).toContain('project.settings.manage')
    expect((await send(context, who, 'get', '/api/projects?archived=x')).status).toBe(400)
  })

  it('modifie les réglages, jamais la clé ; un corps vide ou inconnu est refusé', async () => {
    const who = await creator()
    const other = await person(context, `lead${SUFFIX}`)
    const created = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })
    const path = `/api/projects/${created.body.id}`

    const changed = await send(context, who, 'patch', path, {
      name: 'Renommé',
      description: 'Nouveau',
      category: null,
      leadId: other.id,
    })
    const cleared = await send(context, who, 'patch', path, { leadId: null })

    expect(changed.status).toBe(200)
    expect(changed.body).toMatchObject({
      key: 'PRA',
      name: 'Renommé',
      description: 'Nouveau',
      lead: { id: other.id },
    })
    expect(cleared.body.lead).toBeNull()
    for (const body of [{}, { key: 'ZZZ' }, { name: '' }, { leadId: 'x' }, { other: 1 }]) {
      expect((await send(context, who, 'patch', path, body)).status).toBe(400)
    }
    expect(
      (await context.prisma.project.findUniqueOrThrow({ where: { id: created.body.id } })).key,
    ).toBe('PRA')
    expect(await auditOf('project.update')).toBeGreaterThanOrEqual(2)
  })

  it("règle l'onglet d'ouverture du projet : tableau par défaut, liste fermée, réservé aux gestionnaires", async () => {
    const who = await creator()
    const member = await person(context, `member${SUFFIX}`)
    const created = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })
    const path = `/api/projects/${created.body.id}`
    await send(context, who, 'post', `${path}/members`, {
      principalType: 'user',
      principalId: member.id,
      role: 'project-member',
    })
    const before = await auditOf('project.update')

    const changed = await send(context, who, 'patch', path, { entryTab: 'backlog' })
    const refused = await send(context, member, 'patch', path, { entryTab: 'overview' })
    const unknown = await send(context, who, 'patch', path, { entryTab: 'parametres' })
    const read = await send(context, member, 'get', path)

    expect(created.body.entryTab).toBe('board')
    expect(changed.status).toBe(200)
    expect(changed.body.entryTab).toBe('backlog')
    expect(refused.status).toBe(403)
    expect(unknown.status).toBe(400)
    expect(read.body.entryTab).toBe('backlog')
    expect((await auditOf('project.update')) - before).toBe(1)
    const event = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'project.update', targetId: created.body.id },
      orderBy: { createdAt: 'desc' },
    })
    expect(event.data).toEqual({ fields: ['entryTab'] })
  })

  it("archive et restaure sans effet quand l'état est déjà celui demandé", async () => {
    const who = await creator()
    const created = await send(context, who, 'post', '/api/projects', { key: 'PRA', name: 'Alpha' })
    const base = `/api/projects/${created.body.id}`
    const before = await auditOf('project.archive')

    const first = await send(context, who, 'post', `${base}/archive`)
    const again = await send(context, who, 'post', `${base}/archive`)
    const restored = await send(context, who, 'post', `${base}/restore`)

    expect(first.body.archivedAt).not.toBeNull()
    expect(again.status).toBe(200)
    expect(restored.body.archivedAt).toBeNull()
    expect((await auditOf('project.archive')) - before).toBe(1)
  })
})
