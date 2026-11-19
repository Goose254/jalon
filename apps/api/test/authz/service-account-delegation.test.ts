import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { person, purgePeople, send } from '../support/people.js'
import type { Person } from '../support/people.js'
import {
  grantToServiceAccount,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@sadeleg.example.test'
const EXPIRES = (): string => new Date(Date.now() + 30 * 86_400_000).toISOString()

describe("un jeton ne porte que ce que celui qui l'émet pourrait accorder", () => {
  let context: AccountsContext
  let manager: Person
  let owner: Person
  let projectX: string
  let projectY: string
  let accountId: string

  beforeAll(async () => {
    context = await createAccountsApp()
    const role = await context.prisma.role.create({
      data: {
        slug: 'custom-sa-manager',
        name: 'Suite gestion des comptes de service',
        scope: 'instance',
        keys: ['instance.service_accounts.manage'],
      },
    })
    manager = await person(context, `manager${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: manager.id }, role.slug)
    owner = await person(context, `owner${SUFFIX}`)
    await grantRole(context.prisma, { type: 'user', id: owner.id }, 'instance-admin')
    projectX = (
      await send(context, owner, 'post', '/api/projects', { key: 'SADX', name: 'Projet X' })
    ).body.id
    projectY = (
      await send(context, owner, 'post', '/api/projects', { key: 'SADY', name: 'Projet Y' })
    ).body.id
    await grantRole(context.prisma, { type: 'user', id: manager.id }, 'project-admin', projectY)
    accountId = await seedServiceAccount(context, owner.id, 'deleg')
    await grantToServiceAccount(context, accountId, 'project-admin', { projectId: projectX })
    await grantToServiceAccount(context, accountId, 'project-lead', { projectId: projectY })
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['SADX', 'SADY'])
    await context.prisma.role.deleteMany({ where: { slug: 'custom-sa-manager' } })
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.apiToken.deleteMany({ where: { serviceAccountId: accountId } })
  })

  const create = (who: Person, extra: object = {}) =>
    send(context, who, 'post', `/api/admin/service-accounts/${accountId}/tokens`, {
      name: 'jeton',
      expiresAt: EXPIRES(),
      ...extra,
    })

  it("refuse le jeton d'un compte qui porte un projet que l'émetteur ne détient pas", async () => {
    const refused = await create(manager)

    expect(refused.status).toBe(403)
    expect(refused.text).not.toMatch(/SADX|Projet X/)
    expect(await context.prisma.apiToken.count({ where: { serviceAccountId: accountId } })).toBe(0)
  })

  it('refuse aussi un jeton limité au projet que l émetteur ne détient pas', async () => {
    expect((await create(manager, { projects: [projectX] })).status).toBe(403)
    expect((await create(manager, { projects: [projectX, projectY] })).status).toBe(403)
  })

  it("accepte un jeton limité aux projets que l'émetteur détient", async () => {
    const created = await create(manager, { projects: [projectY] })

    expect(created.status).toBe(201)
    expect(created.body.token).toMatch(/^jln_/)
  })

  it("laisse l'émetteur qui détient tout ce que le compte porte", async () => {
    expect((await create(owner)).status).toBe(201)
  })

  it('dit pour chaque accord si l appelant peut le déléguer', async () => {
    const listed = await send(
      context,
      manager,
      'get',
      `/api/admin/service-accounts/${accountId}/grants`,
    )

    const byProject = Object.fromEntries(
      listed.body.grants.map((grant: { project: { key: string }; delegable: boolean }) => [
        grant.project.key,
        grant.delegable,
      ]),
    )
    expect(byProject).toEqual({ SADX: false, SADY: true })
  })

  it('refuse de réactiver un compte dont les accords dépassent ceux du réactivateur', async () => {
    await context.prisma.user.update({ where: { id: accountId }, data: { status: 'deactivated' } })

    const refused = await send(
      context,
      manager,
      'post',
      `/api/admin/service-accounts/${accountId}/reactivate`,
    )
    const allowed = await send(
      context,
      owner,
      'post',
      `/api/admin/service-accounts/${accountId}/reactivate`,
    )

    expect(refused.status).toBe(403)
    expect(allowed.status).toBe(200)
  })
})
