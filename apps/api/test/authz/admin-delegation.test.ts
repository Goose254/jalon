import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@delegation.example.test'

describe("administration des comptes : la clé de gestion n'ouvre pas l'administration de l'instance", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgePeople(context, SUFFIX)
    await flushTestValkey(context.valkey.client)
  })

  const helpdesk = async (): Promise<Person> => {
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-helpdesk',
        name: 'Suite assistance',
        scope: 'instance',
        keys: ['instance.users.manage'],
      },
    })
    const who = await person(context, `helpdesk${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: who.id }, role.slug)

    return who
  }

  const adminAccount = (): Promise<Person> =>
    withInstanceRole(context, `admin${SUFFIX}`, 'instance-admin')

  it("refuse d'élever un compte, d'inviter un administrateur ou de toucher un administrateur", async () => {
    const [desk, admin, ordinary] = [
      await helpdesk(),
      await adminAccount(),
      await person(context, `ordinary${SUFFIX}`),
    ]
    const invitation = await send(context, admin, 'post', '/api/admin/invitations', {
      email: `pending${SUFFIX}`,
      grantsAdmin: true,
    })

    const refusals = [
      await send(context, desk, 'patch', `/api/admin/users/${desk.id}`, { isInstanceAdmin: true }),
      await send(context, desk, 'patch', `/api/admin/users/${ordinary.id}`, {
        isInstanceAdmin: true,
      }),
      await send(context, desk, 'patch', `/api/admin/users/${admin.id}`, {
        isInstanceAdmin: false,
      }),
      await send(context, desk, 'post', '/api/admin/invitations', {
        email: `grants${SUFFIX}`,
        grantsAdmin: true,
      }),
      await send(context, desk, 'post', `/api/admin/invitations/${invitation.body.id}/renew`),
      await send(context, desk, 'post', `/api/admin/users/${admin.id}/reset-link`),
      await send(context, desk, 'post', `/api/admin/users/${admin.id}/deactivate`),
      await send(context, desk, 'post', `/api/admin/users/${admin.id}/sessions/revoke-all`),
    ]

    expect(refusals.map((response) => response.status)).toEqual(Array(8).fill(403))
    expect(
      await context.prisma.roleBinding.count({
        where: { principalId: { in: [desk.id, ordinary.id] }, role: { slug: 'instance-admin' } },
      }),
    ).toBe(0)
    expect(await context.prisma.user.findUnique({ where: { id: admin.id } })).toMatchObject({
      status: 'active',
    })
  })

  it('laisse la gestion ordinaire des comptes', async () => {
    const desk = await helpdesk()
    const ordinary = await person(context, `ordinary${SUFFIX}`)

    const invited = await send(context, desk, 'post', '/api/admin/invitations', {
      email: `new${SUFFIX}`,
    })
    const reset = await send(context, desk, 'post', `/api/admin/users/${ordinary.id}/reset-link`)
    const deactivated = await send(
      context,
      desk,
      'post',
      `/api/admin/users/${ordinary.id}/deactivate`,
    )
    const reactivated = await send(
      context,
      desk,
      'post',
      `/api/admin/users/${ordinary.id}/reactivate`,
    )

    expect(invited.status).toBe(201)
    expect(reset.status).toBe(200)
    expect(reset.body.link).toMatch(/\/invitation\//)
    expect(deactivated.status).toBe(200)
    expect(reactivated.status).toBe(200)
  })

  it('laisse un administrateur élever, inviter un administrateur et réinitialiser un autre', async () => {
    const admin = await adminAccount()
    const other = await withInstanceRole(context, `other${SUFFIX}`, 'instance-admin')
    const ordinary = await person(context, `ordinary${SUFFIX}`)

    const promoted = await send(context, admin, 'patch', `/api/admin/users/${ordinary.id}`, {
      isInstanceAdmin: true,
    })
    const invited = await send(context, admin, 'post', '/api/admin/invitations', {
      email: `grants${SUFFIX}`,
      grantsAdmin: true,
    })
    const reset = await send(context, admin, 'post', `/api/admin/users/${other.id}/reset-link`)

    expect(promoted.status).toBe(200)
    expect(invited.status).toBe(201)
    expect(reset.status).toBe(200)
  })
})
