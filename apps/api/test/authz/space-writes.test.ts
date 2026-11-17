import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AuthzService } from '../../src/authz/authz.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { newPage, purgeSpaces } from '../support/documents.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@spacewrites.example.test'
const KEYS = ['SWA', 'SWB']

describe("chaque écriture sur un espace ou une page laisse l'événement prévu et relève la version des droits quand elle peut changer qui voit quoi", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await purgeSpaces(context, KEYS)
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
  })

  it('suit chaque route : événement du bon nom, version relevée pour les accords, les restrictions et les déplacements', async () => {
    const bump = vi.spyOn(AuthzService.prototype, 'bumpVersion')
    const admin = await withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'user',
        principalId: admin.id,
        scopeType: 'instance',
        roleId: (await context.prisma.role.findUniqueOrThrow({ where: { slug: 'space-creator' } }))
          .id,
      },
    })
    const user = await person(context, `user${SUFFIX}`)
    const seen: string[] = []
    const step = async (
      action: string,
      bumps: boolean,
      run: () => ReturnType<typeof send>,
    ): Promise<Record<string, string>> => {
      const before = bump.mock.calls.length
      const events = await context.prisma.auditEvent.count({ where: { action } })
      const response = await run()
      expect(response.status, action).toBeLessThan(300)
      expect(bump.mock.calls.length > before, `${action}: version`).toBe(bumps)
      expect(await context.prisma.auditEvent.count({ where: { action } }), `${action}: audit`).toBe(
        events + 1,
      )
      seen.push(action)

      return response.body
    }

    const space = await step('space.create', true, () =>
      send(context, admin, 'post', '/api/spaces', { key: 'SWA', name: 'W' }),
    )
    const base = `/api/spaces/${space.id}`
    await step('space.update', false, () => send(context, admin, 'patch', base, { name: 'W2' }))
    await step('space.archive', false, () => send(context, admin, 'post', `${base}/archive`))
    await step('space.restore', false, () => send(context, admin, 'post', `${base}/restore`))
    const member = await step('space.member_add', true, () =>
      send(context, admin, 'post', `${base}/members`, {
        principalType: 'user',
        principalId: user.id,
        role: 'space-viewer',
      }),
    )
    await step('space.member_change', true, () =>
      send(context, admin, 'patch', `${base}/members/${member.id}`, { role: 'space-member' }),
    )
    await step('space.member_remove', true, () =>
      send(context, admin, 'delete', `${base}/members/${member.id}`),
    )
    const other = await step('space.create', true, () =>
      send(context, admin, 'post', '/api/spaces', { key: 'SWB', name: 'W' }),
    )
    const outsider = await withInstanceRole(context, `outsider${SUFFIX}`, 'instance-admin')
    await step('space.self_grant', true, () =>
      send(context, outsider, 'post', `/api/admin/spaces/${other.id}/self-grant`, {
        role: 'space-viewer',
      }),
    )

    const owner = await person(context, `owner${SUFFIX}`)
    const spaceId = space.id as string
    const page = await newPage(context, spaceId, 'P', null, owner)
    const target = await newPage(context, spaceId, 'Q', null, owner)
    await step('page.restrict', true, () =>
      send(context, admin, 'put', `/api/pages/${page}/restrictions/view`, {
        principals: [{ type: 'user', id: admin.id }],
      }),
    )
    await step('page.unrestrict', true, () =>
      send(context, admin, 'delete', `/api/pages/${page}/restrictions/view`),
    )
    const before = bump.mock.calls.length
    await send(context, admin, 'post', `/api/pages/${page}/move`, { parentId: target })
    expect(bump.mock.calls.length).toBeGreaterThan(before)

    expect(seen).toHaveLength(11)
    const events = await context.prisma.auditEvent.findMany({
      where: { actorId: { in: [admin.id, outsider.id] } },
    })
    expect(JSON.stringify(events.map((event) => event.data))).not.toMatch(
      /password|token|secret|hash|cookie/i,
    )
    expect(events.every((event) => event.targetId !== null)).toBe(true)
  })
})
