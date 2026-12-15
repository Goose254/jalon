import type { AddressInfo } from 'node:net'

import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { attemptUpgrade } from '../support/collab-client.js'
import { restrict, user } from '../support/documents.js'
import { guestAccount, purgeGuestWorld, seedGuestWorld } from '../support/guests.js'
import type { GuestWorld } from '../support/guests.js'
import { send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@guest-closed.example.test'
const KEYS = ['GCA']
const SPACES = ['GCS']

describe('accès invité : jamais membre, et les autres entrées fermées', () => {
  let context: AccountsContext
  let world: GuestWorld
  let guest: Person
  let port: number

  beforeAll(async () => {
    context = await createAccountsApp()
    await context.app.listen(0, '127.0.0.1')
    port = (context.app.getHttpServer().address() as AddressInfo).port
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.group.deleteMany({ where: { name: 'suite-invites' } })
    await purgeGuestWorld(context, SUFFIX, KEYS, SPACES)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedGuestWorld(context, SUFFIX, 'GCA', 'GCS')
    guest = await guestAccount(context, world, `guest${SUFFIX}`)
  }

  it('refuse un invité comme membre, responsable, assigné, entrée de restriction, accord ou membre de groupe', async () => {
    await seed()
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const group = await context.prisma.group.create({ data: { name: 'suite-invites' } })

    const member = await send(context, world.admin, 'post', `${world.base}/members`, {
      principalType: 'user',
      principalId: guest.id,
      role: 'project-viewer',
    })
    const lead = await send(context, world.admin, 'patch', world.base, { leadId: guest.id })
    const issue = (await send(context, world.admin, 'get', world.issuePath)).body
    const assignee = await send(context, world.admin, 'patch', world.issuePath, {
      assigneeId: guest.id,
      version: issue.version,
    })
    const restriction = await restrict(context, world.spaceOwner, world.pageId, 'view', [
      user(world.spaceOwner),
      user(guest),
    ])
    const grant = await send(context, admin, 'post', '/api/admin/grants', {
      principalType: 'user',
      principalId: guest.id,
      role: 'instance-admin',
    })
    const grouped = await send(context, admin, 'post', `/api/admin/groups/${group.id}/members`, {
      userId: guest.id,
    })

    for (const response of [member, lead, assignee, restriction, grant, grouped]) {
      expect(response.status, JSON.stringify(response.body)).toBeGreaterThanOrEqual(400)
      expect(response.status).toBeLessThan(500)
    }
    expect(await context.prisma.roleBinding.count({ where: { principalId: guest.id } })).toBe(0)
    expect(await context.prisma.groupMember.count({ where: { userId: guest.id } })).toBe(0)
    expect(await context.prisma.pageRestriction.count({ where: { principalId: guest.id } })).toBe(0)
  })

  it("la base refuse elle-même un invité observateur, filtre, accord, ou le changement de genre d'un compte", async () => {
    await seed()
    const attempts = [
      context.prisma.issueWatcher.create({ data: { issueId: world.issueId, userId: guest.id } }),
      context.prisma.savedFilter.create({
        data: { ownerId: guest.id, projectId: world.projectId, name: 'x', query: {} },
      }),
      context.prisma.issue.update({ where: { id: world.issueId }, data: { assigneeId: guest.id } }),
      context.prisma.project.update({ where: { id: world.projectId }, data: { leadId: guest.id } }),
      context.prisma.user.update({ where: { id: guest.id }, data: { kind: 'person' } }),
      context.prisma.user.update({ where: { id: world.member.id }, data: { kind: 'guest' } }),
      context.prisma.guestShare.create({
        data: {
          guestId: world.member.id,
          issueId: world.issueId,
          projectId: world.projectId,
          level: 'read',
        },
      }),
    ]

    for (const attempt of attempts) {
      await expect(attempt).rejects.toThrow()
    }
  })

  it("n'apparaît ni dans l'annuaire ni parmi les personnes d'un projet", async () => {
    await seed()
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')

    const directory = await send(context, admin, 'get', '/api/directory/users?q=guest')
    const people = await send(context, world.admin, 'get', `${world.base}/people?q=Invit`)
    const all = await send(context, world.admin, 'get', `${world.base}/people`)

    expect(directory.status).toBe(200)
    expect(JSON.stringify(directory.body)).not.toContain(guest.id)
    expect(JSON.stringify(people.body)).not.toContain(guest.id)
    expect(JSON.stringify(all.body)).not.toContain(guest.id)
  })

  it("ferme à la session d'un invité la WebSocket de co-édition, le serveur MCP et l'API publique", async () => {
    await seed()

    expect(await attemptUpgrade({ port, cookie: guest.cookie })).toBe(401)
    const mcp = await request(context.server())
      .post('/api/mcp')
      .set('Cookie', guest.cookie)
      .set('Origin', TEST_APP_ORIGIN)
      .set('Content-Type', 'application/json')
      .send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    const v1 = await request(context.server()).get('/api/v1/projects').set('Cookie', guest.cookie)
    const me = await request(context.server()).get('/api/auth/me').set('Cookie', guest.cookie)

    expect(mcp.status).toBe(401)
    expect(v1.status).toBe(401)
    expect(me.status).toBe(403)
    expect(me.body.reason).toBe('guest_only')
  })

  it("refuse une session d'invité sans la marque d'invité, et la marque d'invité sur une personne", async () => {
    await seed()
    const { SessionService } = await import('../../src/session/session.service.js')
    const sessions = context.app.get(SessionService)
    const unmarked = await sessions.create({
      userId: guest.id,
      ip: null,
      userAgent: null,
      method: 'local',
    })
    const marked = await sessions.create({
      userId: world.member.id,
      ip: null,
      userAgent: null,
      method: 'local',
      guest: true,
    })

    const asGuest = await request(context.server())
      .get('/api/guest/me')
      .set('Cookie', `jalon_sid=${unmarked}`)
    const asMember = await request(context.server())
      .get(world.base)
      .set('Cookie', `jalon_sid=${marked}`)

    expect(asGuest.status).toBe(401)
    expect(asMember.status).toBe(401)
  })
})
