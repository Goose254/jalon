import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { ServiceAccountRepo } from '../../src/service-accounts/service-account.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { purgePeople, send, withInstanceRole } from '../support/people.js'
import type { Person } from '../support/people.js'
import { countingClient } from '../support/query-count.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@sasummary.example.test'
const BASE = '/api/admin/service-accounts'
const DAY = 86_400_000

type Row = {
  id: string
  grantCount: number
  activeTokenCount: number
  nextTokenExpiry: string | null
  lastUsedAt: string | null
}

describe('comptes de service : résumé de la liste, clés effectives et rôles accordables', () => {
  let context: AccountsContext
  let world: TicketWorld
  let admin: Person

  const list = async (): Promise<Row[]> =>
    (await send(context, admin, 'get', BASE)).body.serviceAccounts as Row[]

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'SASUM')
    admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    await grantRole(
      context.prisma,
      { type: 'user', id: admin.id },
      'project-admin',
      world.projectId,
    )
  })

  afterAll(async () => {
    await context.prisma.roleBinding.deleteMany({
      where: { role: { slug: 'suite-sa-gestion' } },
    })
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['SASUM'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('résume les accords et les jetons de chaque compte', async () => {
    const id = await seedServiceAccount(context, admin.id, 'resume')
    const empty = await seedServiceAccount(context, admin.id, 'resume-vide')
    await grantToServiceAccount(context, id, 'project-member', { projectId: world.projectId })
    const soon = await issueToken(context, admin.id, id, { days: 10 })
    await issueToken(context, admin.id, id, { days: 100 })
    const revoked = await issueToken(context, admin.id, id, { days: 2 })
    await send(context, admin, 'delete', `${BASE}/${id}/tokens/${revoked.id}`)
    const usedAt = new Date(Date.now() - DAY)
    await context.prisma.apiToken.update({
      where: { id: revoked.id },
      data: { lastUsedAt: usedAt },
    })

    const rows = await list()
    const row = rows.find((entry) => entry.id === id)
    expect(row).toMatchObject({
      grantCount: 1,
      activeTokenCount: 2,
      nextTokenExpiry: soon.expiresAt.toISOString(),
      lastUsedAt: usedAt.toISOString(),
    })
    expect(rows.find((entry) => entry.id === empty)).toMatchObject({
      grantCount: 0,
      activeTokenCount: 0,
      nextTokenExpiry: null,
      lastUsedAt: null,
    })
  })

  it('lit la liste avec le même nombre de requêtes quel que soit le nombre de comptes', async () => {
    const { client, count } = countingClient(context)
    const repo = new ServiceAccountRepo(client)
    const seed = async (name: string): Promise<void> => {
      const id = await seedServiceAccount(context, admin.id, name)
      await grantToServiceAccount(context, id, 'project-viewer', { projectId: world.projectId })
      await issueToken(context, admin.id, id)
    }
    await seed('requetes-1')
    await repo.list()
    const small = count()
    for (let i = 2; i <= 8; i += 1) {
      await seed(`requetes-${i}`)
    }

    const before = count()
    const rows = await repo.list()
    expect(rows.length).toBeGreaterThanOrEqual(8)
    expect(count() - before).toBe(small)
  })

  it("sert les clés de projet et d'espace que les accords donnent au compte", async () => {
    const id = await seedServiceAccount(context, admin.id, 'cles')
    expect((await send(context, admin, 'get', `${BASE}/${id}`)).body.effectiveKeys).toEqual([])

    await grantToServiceAccount(context, id, 'project-viewer', { projectId: world.projectId })
    const keys = (await send(context, admin, 'get', `${BASE}/${id}`)).body.effectiveKeys as string[]
    expect(keys).toContain('project.read')
    expect(keys).not.toContain('project.archive')
    expect(keys.some((key) => key.startsWith('instance.'))).toBe(false)
    expect(keys).toEqual([...keys].sort())
  })

  it("ne propose que les rôles de projet et d'espace que l'appelant peut accorder", async () => {
    const all = await send(context, admin, 'get', `${BASE}/grantable-roles`)
    expect(all.status).toBe(200)
    const roles = all.body.roles as {
      slug: string
      scope: string
      isSystem: boolean
      keys?: unknown
    }[]
    expect(roles.map((role) => role.scope)).not.toContain('instance')
    expect(roles.find((role) => role.slug === 'project-viewer')).toMatchObject({
      scope: 'project',
      isSystem: true,
    })
    expect(roles.find((role) => role.slug === 'space-member')).toMatchObject({ scope: 'space' })
    expect(roles.every((role) => role.keys === undefined)).toBe(true)

    // Un rôle d'instance qui ne porte que la gestion des comptes de service : aucune clé d'administration des projets.
    const role = await context.prisma.role.create({
      data: {
        slug: 'suite-sa-gestion',
        name: 'Suite gestion des comptes de service',
        scope: 'instance',
        keys: ['instance.service_accounts.manage'],
      },
    })
    const modest = await withInstanceRole(context, `modest${SUFFIX}`, role.slug)
    await grantRole(
      context.prisma,
      { type: 'user', id: modest.id },
      'project-member',
      world.projectId,
    )
    const limited = (await send(context, modest, 'get', `${BASE}/grantable-roles`)).body.roles as {
      slug: string
    }[]
    const slugs = limited.map((role) => role.slug)
    expect(slugs).toContain('project-viewer')
    expect(slugs).not.toContain('project-admin')
    expect(slugs).not.toContain('space-member')
    expect(slugs.length).toBeLessThan(roles.length)
  })
})
