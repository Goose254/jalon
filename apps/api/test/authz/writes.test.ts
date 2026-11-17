import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@writes.example.test'

describe('chaque écriture invalide le cache des droits et laisse un événement d’audit', () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await purgePeople(context, SUFFIX, ['WRA'])
    await flushTestValkey(context.valkey.client)
  })

  it('suit chaque route d’écriture : version incrémentée, événement du bon nom, aucun secret', async () => {
    const bump = vi.spyOn(AuthzService.prototype, 'bumpVersion')
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    const user = await person(context, `user${SUFFIX}`)
    const seen: string[] = []
    const step = async (
      action: string,
      run: () => ReturnType<typeof send>,
    ): Promise<Record<string, string>> => {
      const bumps = bump.mock.calls.length
      const events = await context.prisma.auditEvent.count({ where: { action } })
      const response = await run()
      expect(response.status, action).toBeLessThan(300)
      expect(bump.mock.calls.length, `${action}: version`).toBeGreaterThan(bumps)
      expect(await context.prisma.auditEvent.count({ where: { action } }), `${action}: audit`).toBe(
        events + 1,
      )
      seen.push(action)

      return response.body
    }

    const project = await step('project.create', () =>
      send(context, admin, 'post', '/api/projects', { key: 'WRA', name: 'W' }),
    )
    const base = `/api/projects/${project.id}`
    await step('project.update', () => send(context, admin, 'patch', base, { name: 'W2' }))
    await step('project.archive', () => send(context, admin, 'post', `${base}/archive`))
    await step('project.restore', () => send(context, admin, 'post', `${base}/restore`))
    const member = await step('project.member_add', () =>
      send(context, admin, 'post', `${base}/members`, {
        principalType: 'user',
        principalId: user.id,
        role: 'project-viewer',
      }),
    )
    await step('project.member_change', () =>
      send(context, admin, 'patch', `${base}/members/${member.id}`, { role: 'project-member' }),
    )
    await step('project.member_remove', () =>
      send(context, admin, 'delete', `${base}/members/${member.id}`),
    )
    const outsider = await withInstanceRole(context, `outsider${SUFFIX}`, 'instance-admin')
    await step('project.self_grant', () =>
      send(context, outsider, 'post', `/api/admin/projects/${project.id}/self-grant`, {
        role: 'project-viewer',
      }),
    )
    const role = await step('role.create', () =>
      send(context, admin, 'post', '/api/admin/roles', {
        name: 'Suite w',
        scope: 'instance',
        keys: [],
      }),
    )
    await step('role.update', () =>
      send(context, admin, 'patch', `/api/admin/roles/${role.id}`, {
        keys: ['instance.audit.read'],
      }),
    )
    const group = await step('group.create', () =>
      send(context, admin, 'post', '/api/admin/groups', { name: 'suite-w' }),
    )
    await step('group.update', () =>
      send(context, admin, 'patch', `/api/admin/groups/${group.id}`, { name: 'suite-w2' }),
    )
    await step('group.member_add', () =>
      send(context, admin, 'post', `/api/admin/groups/${group.id}/members`, { userId: user.id }),
    )
    await step('group.member_remove', () =>
      send(context, admin, 'delete', `/api/admin/groups/${group.id}/members/${user.id}`),
    )
    const grant = await step('grant.add', () =>
      send(context, admin, 'post', '/api/admin/grants', {
        principalType: 'user',
        principalId: user.id,
        role: role.id,
      }),
    )
    await step('grant.remove', () =>
      send(context, admin, 'delete', `/api/admin/grants/${grant.id}`),
    )
    await step('group.delete', () =>
      send(context, admin, 'delete', `/api/admin/groups/${group.id}`),
    )
    await step('role.delete', () => send(context, admin, 'delete', `/api/admin/roles/${role.id}`))

    expect(seen).toHaveLength(18)
    const events = await context.prisma.auditEvent.findMany({
      where: { actorId: { in: [admin.id, outsider.id] } },
    })
    expect(JSON.stringify(events.map((event) => event.data))).not.toMatch(
      /password|token|secret|hash|cookie/i,
    )
    expect(events.every((event) => event.targetId !== null)).toBe(true)
  })
})
