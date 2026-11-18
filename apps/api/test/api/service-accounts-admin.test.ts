import { createHash } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call } from '../support/admin.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { purgeServiceAccounts } from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@saadmin.example.test'
const BASE = '/api/admin/service-accounts'

describe('administration des comptes de service', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person

  const create = async (name: string): Promise<string> =>
    (
      await send(context, admin, 'post', BASE, {
        name: `sa-test-${name}`,
        description: 'Un compte.',
      })
    ).body.id as string

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SAADM')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    // L'administrateur détient aussi le rôle d'administrateur du projet : la règle de non-escalade le lui permet.
    await grantRole(
      context.prisma,
      { type: 'user', id: admin.id },
      'project-admin',
      world.projectId,
    )
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['SAADM'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('crée, lit, renomme, décrit, désactive, réactive et liste', async () => {
    const id = await create('cycle')
    const read = await send(context, admin, 'get', `${BASE}/${id}`)
    expect(read.status).toBe(200)
    expect(read.body).toMatchObject({
      id,
      name: 'sa-test-cycle',
      description: 'Un compte.',
      active: true,
      activeTokenCount: 0,
      createdBy: { id: admin.id },
    })

    const renamed = await send(context, admin, 'patch', `${BASE}/${id}`, {
      name: 'sa-test-cycle-2',
      description: 'Autre',
    })
    expect(renamed.body).toMatchObject({ name: 'sa-test-cycle-2', description: 'Autre' })
    expect((await send(context, admin, 'patch', `${BASE}/${id}`, {})).status).toBe(400)

    expect((await send(context, admin, 'post', `${BASE}/${id}/deactivate`)).body.active).toBe(false)
    expect((await send(context, admin, 'post', `${BASE}/${id}/reactivate`)).body.active).toBe(true)
    const list = await send(context, admin, 'get', BASE)
    expect((list.body.serviceAccounts as { id: string }[]).map((entry) => entry.id)).toContain(id)
  })

  it("un compte de service n'est ni une personne de l'annuaire ni un compte de l'administration des comptes", async () => {
    const id = await create('annuaire')
    const users = await send(context, admin, 'get', '/api/admin/users')
    expect((users.body.users as { id: string }[]).map((user) => user.id)).not.toContain(id)
    expect((await send(context, admin, 'get', `/api/admin/users/${id}`)).status).toBe(404)
    expect((await send(context, admin, 'post', `/api/admin/users/${id}/reset-link`)).status).toBe(
      404,
    )
    const found = await send(context, admin, 'get', '/api/directory/users?q=sa-test-annuaire')
    expect(found.status).toBe(200)
    expect(JSON.stringify(found.body)).not.toContain(id)
  })

  it('refuse la suppression avec des jetons actifs sauf si elle est forcée, qui les révoque', async () => {
    const id = await create('suppression')
    const token = await send(context, admin, 'post', `${BASE}/${id}/tokens`, {
      name: 'ci',
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    })
    expect(token.status).toBe(201)
    const refused = await send(context, admin, 'delete', `${BASE}/${id}`)
    expect(refused.status).toBe(409)
    expect(refused.body.reason).toBe('tokens_active')
    expect((await send(context, admin, 'get', `${BASE}/${id}`)).body.activeTokenCount).toBe(1)

    expect((await send(context, admin, 'delete', `${BASE}/${id}?force=true`)).status).toBe(204)
    expect((await send(context, admin, 'get', `${BASE}/${id}`)).status).toBe(404)
    expect(await context.prisma.apiToken.count({ where: { id: token.body.id as string } })).toBe(0)
    const events = await context.prisma.auditEvent.findMany({
      where: { targetId: id, action: 'service_account.delete' },
    })
    expect(events).toHaveLength(1)
    expect(events[0]?.data).toMatchObject({ tokensRevoked: 1 })
  })

  it('supprime sans jeton et emporte ses accords', async () => {
    const id = await create('accords')
    await send(context, admin, 'post', `${BASE}/${id}/grants`, {
      role: 'project-viewer',
      projectId: world.projectId,
    })
    expect(await context.prisma.roleBinding.count({ where: { principalId: id } })).toBe(1)
    expect((await send(context, admin, 'delete', `${BASE}/${id}`)).status).toBe(204)
    expect(await context.prisma.roleBinding.count({ where: { principalId: id } })).toBe(0)
  })

  describe('accords', () => {
    it("accorde et retire un rôle de projet, refuse un rôle d'instance et un rôle de l'autre portée", async () => {
      const id = await create('accord')
      const added = await send(context, admin, 'post', `${BASE}/${id}/grants`, {
        role: 'project-member',
        projectId: world.projectId,
      })
      expect(added.status).toBe(201)
      expect(added.body).toMatchObject({
        role: { slug: 'project-member' },
        scopeType: 'project',
        project: { id: world.projectId },
      })
      expect((await send(context, admin, 'get', `${BASE}/${id}/grants`)).body.grants).toHaveLength(
        1,
      )
      expect(
        (
          await send(context, admin, 'post', `${BASE}/${id}/grants`, {
            role: 'project-member',
            projectId: world.projectId,
          })
        ).body.reason,
      ).toBe('already_granted')

      for (const body of [
        { role: 'instance-admin', projectId: world.projectId },
        { role: 'project-creator', projectId: world.projectId },
        { role: 'space-member', projectId: world.projectId },
        { role: 'project-member' },
        { role: 'project-member', projectId: world.projectId, spaceId: world.projectId },
      ]) {
        expect((await send(context, admin, 'post', `${BASE}/${id}/grants`, body)).status).toBe(400)
      }

      const removed = await send(context, admin, 'delete', `${BASE}/${id}/grants/${added.body.id}`)
      expect(removed.status).toBe(204)
      expect((await send(context, admin, 'get', `${BASE}/${id}/grants`)).body.grants).toHaveLength(
        0,
      )
    })

    it("applique la règle de non-escalade à l'administrateur qui accorde", async () => {
      const id = await create('escalade')
      const modest = await withInstanceRole(context, `modest${SUFFIX}`, 'instance-admin')
      await grantRole(
        context.prisma,
        { type: 'user', id: modest.id },
        'project-member',
        world.projectId,
      )
      const tooMuch = await send(context, modest, 'post', `${BASE}/${id}/grants`, {
        role: 'project-admin',
        projectId: world.projectId,
      })
      expect(tooMuch.status).toBe(403)
      const fine = await send(context, modest, 'post', `${BASE}/${id}/grants`, {
        role: 'project-viewer',
        projectId: world.projectId,
      })
      expect(fine.status).toBe(201)
      const blind = await send(context, modest, 'post', `${BASE}/${id}/grants`, {
        role: 'project-viewer',
        projectId: '00000000-0000-7000-8000-000000000009',
      })
      expect(blind.status).toBe(403)
    })

    it("n'admet ni compte de service ni groupe en dehors de ses propres routes d'accords", async () => {
      const id = await create('hors-route')
      const asMember = await send(context, world.admin, 'post', `${world.base}/members`, {
        principalType: 'service_account',
        principalId: id,
        role: 'project-viewer',
      })
      expect(asMember.status).toBe(400)
      const instance = await send(context, admin, 'post', '/api/admin/grants', {
        principalType: 'service_account',
        principalId: id,
        role: 'project-creator',
      })
      expect(instance.status).toBe(400)
    })
  })

  describe('jetons', () => {
    const body = (days: number, extra: object = {}): object => ({
      name: 'jeton',
      expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      ...extra,
    })

    it('sert la valeur une seule fois, la garde hachée, et la liste ne la montre jamais', async () => {
      const id = await create('jeton')
      const created = await send(context, admin, 'post', `${BASE}/${id}/tokens`, body(30))
      expect(created.status).toBe(201)
      const token = created.body.token as string
      expect(token).toMatch(/^jln_[A-Za-z0-9_-]{49}$/)
      expect(created.body).toMatchObject({
        prefix: 'jln_',
        lastFour: token.slice(-4),
        state: 'active',
      })

      const row = await context.prisma.apiToken.findUniqueOrThrow({
        where: { id: created.body.id as string },
      })
      expect(row.tokenHash).toBe(createHash('sha256').update(token).digest('hex'))
      expect(JSON.stringify(row)).not.toContain(token)

      const listed = await send(context, admin, 'get', `${BASE}/${id}/tokens`)
      expect(JSON.stringify(listed.body)).not.toContain(token)
      expect(listed.body.tokens[0]).toMatchObject({
        name: 'jeton',
        lastFour: token.slice(-4),
        lastUsedAt: null,
      })

      const events = await context.prisma.auditEvent.findMany({
        where: { targetId: id, action: 'api_token.create' },
      })
      expect(events).toHaveLength(1)
      expect(JSON.stringify(events)).not.toContain(token)
    })

    it('exige une échéance future et au plus un an, et juge la restriction contre les accords du compte', async () => {
      const id = await create('echeance')
      await send(context, admin, 'post', `${BASE}/${id}/grants`, {
        role: 'project-member',
        projectId: world.projectId,
      })
      const post = (payload: object) =>
        send(context, admin, 'post', `${BASE}/${id}/tokens`, payload)

      expect((await post({ name: 'x' })).status).toBe(400)
      expect((await post(body(-1))).status).toBe(400)
      expect((await post(body(367))).status).toBe(400)
      expect((await post(body(364))).status).toBe(201)
      expect((await post(body(30, { permissions: ['instance.audit.read'] }))).status).toBe(400)
      expect(
        (await post(body(30, { permissions: ['project.read', 'project.archive'] }))).status,
      ).toBe(400)
      expect((await post(body(30, { projects: [world.viewer.id] }))).status).toBe(400)
      const narrowed = await post(
        body(30, { permissions: ['project.read'], projects: [world.projectId] }),
      )
      expect(narrowed.status).toBe(201)
      expect(narrowed.body.narrowing).toEqual({
        permissions: ['project.read'],
        projects: [world.projectId],
      })
    })

    it('révoque un jeton, sans effet sur un jeton déjà révoqué, et audite la révocation', async () => {
      const id = await create('revocation')
      const created = await send(context, admin, 'post', `${BASE}/${id}/tokens`, body(30))
      const tokenId = created.body.id as string
      expect((await send(context, admin, 'delete', `${BASE}/${id}/tokens/${tokenId}`)).status).toBe(
        204,
      )
      expect((await send(context, admin, 'delete', `${BASE}/${id}/tokens/${tokenId}`)).status).toBe(
        204,
      )
      const listed = await send(context, admin, 'get', `${BASE}/${id}/tokens`)
      expect(listed.body.tokens[0].state).toBe('revoked')
      expect(
        await context.prisma.auditEvent.count({
          where: { targetId: id, action: 'api_token.revoke' },
        }),
      ).toBe(1)
      expect(
        (
          await send(
            context,
            admin,
            'delete',
            `${BASE}/${id}/tokens/00000000-0000-7000-8000-000000000009`,
          )
        ).status,
      ).toBe(404)
    })

    it('refuse de créer un jeton pour un compte désactivé', async () => {
      const id = await create('inactif')
      await send(context, admin, 'post', `${BASE}/${id}/deactivate`)
      expect((await send(context, admin, 'post', `${BASE}/${id}/tokens`, body(30))).status).toBe(
        409,
      )
    })
  })

  it("audite le cycle de vie, les accords et les jetons, sous le nom de l'administrateur", async () => {
    const id = await create('audit')
    await send(context, admin, 'post', `${BASE}/${id}/grants`, {
      role: 'project-viewer',
      projectId: world.projectId,
    })
    await send(context, admin, 'post', `${BASE}/${id}/deactivate`)
    const actions = (
      await context.prisma.auditEvent.findMany({
        where: { targetId: id },
        orderBy: { createdAt: 'asc' },
      })
    ).map((event) => [event.action, event.actorId])
    expect(actions).toEqual([
      ['service_account.create', admin.id],
      ['service_account.grant_add', admin.id],
      ['service_account.deactivate', admin.id],
    ])
  })

  it('ferme les routes aux autres comptes', async () => {
    expect((await call(context, 'get', BASE, world.member.cookie)).status).toBe(403)
    expect((await call(context, 'get', BASE)).status).toBe(401)
    const outsider = await person(context, `nobody${SUFFIX}`)
    expect((await send(context, outsider, 'post', BASE, { name: 'x' })).status).toBe(403)
  })
})
