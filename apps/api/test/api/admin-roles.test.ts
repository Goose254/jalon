import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@adminroles.example.test'

describe('administration : rôles et catalogue', () => {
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
    await purgePeople(context, SUFFIX, ['ARA'])
    await context.prisma.role.deleteMany({
      where: { isSystem: false, name: { startsWith: 'Suite' } },
    })
    await flushTestValkey(context.valkey.client)
  })

  const create = (body: object): ReturnType<typeof send> =>
    send(context, admin, 'post', '/api/admin/roles', body)

  it('liste les rôles système et personnalisés, leur portée, leurs clés et le nombre d’accords', async () => {
    const custom = await create({
      name: 'Suite audit',
      scope: 'instance',
      keys: ['instance.audit.read'],
    })
    const user = await person(context, `user${SUFFIX}`)
    await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: user.id,
      role: custom.body.id,
    })

    const list = await send(context, admin, 'get', '/api/admin/roles')

    const bySlug = Object.fromEntries(list.body.roles.map((r: { slug: string }) => [r.slug, r]))
    expect(list.status).toBe(200)
    expect(bySlug['instance-admin']).toMatchObject({ scope: 'instance', isSystem: true })
    expect(bySlug['instance-admin'].keys).toContain('instance.roles.manage')
    expect(bySlug['project-viewer']).toMatchObject({
      scope: 'project',
      keys: ['project.read', 'page.read'],
    })
    expect(bySlug[custom.body.slug]).toMatchObject({
      isSystem: false,
      keys: ['instance.audit.read'],
      grantCount: 1,
    })
  })

  it('le catalogue regroupe les clés par domaine avec leurs portées', async () => {
    const response = await send(context, admin, 'get', '/api/admin/permissions')

    expect(response.status).toBe(200)
    const areas = Object.fromEntries(response.body.areas.map((a: { area: string }) => [a.area, a]))
    expect(Object.keys(areas)).toEqual(
      expect.arrayContaining(['instance', 'project', 'issue', 'page', 'sprint']),
    )
    expect(areas.project.keys).toContainEqual({ key: 'project.read', scopes: ['project'] })
    expect(areas.page.keys).toContainEqual({ key: 'page.edit', scopes: ['project', 'space'] })
  })

  it('crée un rôle, par liste de clés ou par copie, avec une portée fixe', async () => {
    const listed = await create({
      name: 'Suite liste',
      scope: 'project',
      keys: ['project.read', 'project.read', 'issue.create'],
    })
    const copied = await create({ name: 'Suite copie', copyFrom: 'project-lead' })
    const edited = await create({
      name: 'Suite copie 2',
      copyFrom: 'project-lead',
      keys: ['project.read'],
    })

    expect([listed.status, copied.status, edited.status]).toEqual([201, 201, 201])
    expect(listed.body).toMatchObject({
      scope: 'project',
      keys: ['project.read', 'issue.create'],
      isSystem: false,
    })
    expect(listed.body.slug).toMatch(/^custom-/)
    expect(copied.body.scope).toBe('project')
    expect(copied.body.keys).toContain('sprint.manage')
    expect(edited.body.keys).toEqual(['project.read'])
  })

  it('refuse les clés hors catalogue ou hors portée, une portée qui contredit la copie, et un corps incomplet', async () => {
    const results = await Promise.all([
      create({ name: 'Suite a', scope: 'project', keys: ['instance.audit.read'] }),
      create({ name: 'Suite b', scope: 'instance', keys: ['project.read'] }),
      create({ name: 'Suite c', scope: 'instance', keys: ['nope.key'] }),
      create({ name: 'Suite d', scope: 'instance', copyFrom: 'project-viewer' }),
      create({ name: 'Suite e', copyFrom: 'inconnu' }),
      create({ name: 'Suite f' }),
      create({ name: 'Suite g', scope: 'instance', keys: [], slug: 'instance-admin' }),
    ])

    expect(results.map((r) => r.status)).toEqual([400, 400, 400, 400, 400, 400, 400])
    expect(await context.prisma.role.count({ where: { name: { startsWith: 'Suite' } } })).toBe(0)
  })

  it('renomme et change les clés d’un rôle personnalisé, journalise avant et après, sans changer la portée', async () => {
    const created = await create({ name: 'Suite édit', scope: 'project', keys: ['project.read'] })
    const path = `/api/admin/roles/${created.body.id}`

    const changed = await send(context, admin, 'patch', path, {
      name: 'Suite édité',
      keys: ['project.read', 'issue.create'],
    })
    const scope = await send(context, admin, 'patch', path, { scope: 'instance' })
    const wrongKey = await send(context, admin, 'patch', path, { keys: ['instance.audit.read'] })

    expect(changed.body).toMatchObject({
      name: 'Suite édité',
      scope: 'project',
      keys: ['project.read', 'issue.create'],
    })
    expect([scope.status, wrongKey.status]).toEqual([400, 400])
    const event = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'role.update', targetId: created.body.id },
    })
    expect(event.data).toMatchObject({
      nameBefore: 'Suite édit',
      nameAfter: 'Suite édité',
      keysBefore: ['project.read'],
      keysAfter: ['project.read', 'issue.create'],
    })
  })

  it("le retrait d'une clé prend effet aussitôt chez ceux qui tiennent le rôle", async () => {
    const created = await create({
      name: 'Suite audit',
      scope: 'instance',
      keys: ['instance.audit.read'],
    })
    const holder = await person(context, `holder${SUFFIX}`)
    await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: holder.id,
      role: created.body.id,
    })
    expect((await send(context, holder, 'get', '/api/admin/audit-events')).status).toBe(200)

    await send(context, admin, 'patch', `/api/admin/roles/${created.body.id}`, { keys: [] })

    expect((await send(context, holder, 'get', '/api/admin/audit-events')).status).toBe(403)
  })

  it('refuse de modifier ou supprimer un rôle système, et de supprimer un rôle encore accordé', async () => {
    const system = await context.prisma.role.findUniqueOrThrow({
      where: { slug: 'project-member' },
    })
    const created = await create({
      name: 'Suite utilisé',
      scope: 'instance',
      keys: ['instance.audit.read'],
    })
    const holder = await person(context, `holder${SUFFIX}`)
    await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: holder.id,
      role: created.body.id,
    })

    const rename = await send(context, admin, 'patch', `/api/admin/roles/${system.id}`, {
      name: 'X',
    })
    const drop = await send(context, admin, 'delete', `/api/admin/roles/${system.id}`)
    const inUse = await send(context, admin, 'delete', `/api/admin/roles/${created.body.id}`)

    expect([rename.status, drop.status, inUse.status]).toEqual([409, 409, 409])
    expect(inUse.body).toMatchObject({ reason: 'role_in_use' })
    expect(
      await context.prisma.role.count({ where: { id: { in: [system.id, created.body.id] } } }),
    ).toBe(2)
  })

  it('supprime un rôle inutilisé et journalise ; un identifiant inconnu ou mal formé est un 404', async () => {
    const created = await create({ name: 'Suite jetable', scope: 'instance', keys: [] })

    const gone = await send(context, admin, 'delete', `/api/admin/roles/${created.body.id}`)
    const again = await send(context, admin, 'delete', `/api/admin/roles/${created.body.id}`)
    const malformed = await send(context, admin, 'delete', '/api/admin/roles/pas-un-id')

    expect([gone.status, again.status, malformed.status]).toEqual([204, 404, 404])
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'role.delete', targetId: created.body.id },
      }),
    ).toBe(1)
  })
})
