import type { PermissionKey } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { RouteAuditService } from '../../src/security/route-audit.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { call, signedIn } from '../support/admin.js'
import type { Method } from '../support/admin.js'
import { flushTestValkey } from '../support/valkey-test.js'

const ID = '00000000-0000-7000-8000-000000000001'
const CONNECTION = '00000000-0000-7000-8000-000000000002'
const USERS: PermissionKey = 'instance.users.manage'
const AUDIT: PermissionKey = 'instance.audit.read'

/** Toutes les routes d'administration, avec la permission qui les protège. */
const ROUTES: [Method, string, PermissionKey][] = [
  ['get', '/api/admin/users', USERS],
  ['get', `/api/admin/users/${ID}`, USERS],
  ['patch', `/api/admin/users/${ID}`, USERS],
  ['patch', `/api/admin/users/${ID}/profile`, USERS],
  ['delete', `/api/admin/users/${ID}/avatar`, USERS],
  ['post', `/api/admin/users/${ID}/deactivate`, USERS],
  ['post', `/api/admin/users/${ID}/reactivate`, USERS],
  ['post', `/api/admin/users/${ID}/reset-link`, USERS],
  ['post', `/api/admin/users/${ID}/sessions/revoke-all`, USERS],
  ['delete', `/api/admin/users/${ID}/sessions/${'a'.repeat(64)}`, USERS],
  ['get', `/api/admin/users/${ID}/assistants`, USERS],
  ['delete', `/api/admin/users/${ID}/assistants/${CONNECTION}`, USERS],
  ['post', '/api/admin/invitations', USERS],
  ['post', `/api/admin/invitations/${ID}/renew`, USERS],
  ['delete', `/api/admin/invitations/${ID}`, USERS],
  ['get', '/api/admin/access-requests', USERS],
  ['post', `/api/admin/access-requests/${ID}/approve`, USERS],
  ['post', `/api/admin/access-requests/${ID}/refuse`, USERS],
  ['get', '/api/admin/audit-events', AUDIT],
]

describe("routes d'administration", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: '@example.test' } } })
    await flushTestValkey(context.valkey.client)
  })

  it('le manifeste ne contient que ces routes, chacune avec un marqueur de permission instance.*', () => {
    const admin = context.app
      .get(RouteAuditService)
      .manifest()
      .filter((entry) =>
        /^\/api\/admin\/(users|invitations|access-requests|audit-events)/.test(entry.path),
      )
      .map((entry) => `${entry.method} ${entry.path} ${JSON.stringify(entry.marker)}`)
      .sort()
    const expected = ROUTES.map(([method, path, key]) => {
      const pattern = path
        .replace(ID, ':id')
        .replace('a'.repeat(64), ':ref')
        .replace(CONNECTION, ':connectionId')

      return `${method.toUpperCase()} ${pattern} ${JSON.stringify({ kind: 'permission', key, options: {} })}`
    }).sort()

    expect(admin).toEqual(expected)
  })

  it.each(ROUTES)(
    '%s %s : 401 sans session, 403 pour un compte ordinaire',
    async (method, path) => {
      const anonymous = await call(context, method, path)
      const member = await signedIn(context, 'member@example.test')
      const refused = await call(context, method, path, member.session)

      expect([anonymous.status, refused.status]).toEqual([401, 403])
      expect(refused.body).toEqual({ statusCode: 403, message: 'Accès refusé.' })
    },
  )
})
