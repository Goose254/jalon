import { readFileSync } from 'node:fs'

import { SYSTEM_ROLE_SLUGS } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { directAdminGrants, grantInstanceAdmin } from '../support/authz.js'

const MIGRATION = new URL(
  '../../prisma/migrations/20261116140000_authorization_core/migration.sql',
  import.meta.url,
)
const SUFFIX = '@flag.example.test'

/** L'instruction de conversion de l'ancien indicateur, extraite de la migration pour la rejouer sur des données. */
const conversion = (): string => {
  const sql = readFileSync(MIGRATION, 'utf8')

  return sql.slice(sql.indexOf('INSERT INTO "role_binding"'))
}

describe("migration de l'indicateur administrateur et modèle d'accords", () => {
  let context: AccountsContext

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: SUFFIX } } })
    await context.prisma.group.deleteMany({ where: { name: { startsWith: 'flag-' } } })
  })

  const flagged = (name: string, status: 'active' | 'deactivated' | 'invited', flag: boolean) =>
    context.prisma.user.create({
      data: { email: `${name}${SUFFIX}`, displayName: name, status, isInstanceAdmin: flag },
    })

  it("convertit chaque compte porteur de l'indicateur en exactement un accord, quel que soit son statut", async () => {
    const users = [
      await flagged('active', 'active', true),
      await flagged('deactivated', 'deactivated', true),
      await flagged('invited', 'invited', true),
      await flagged('plain', 'active', false),
    ]

    await context.prisma.$executeRawUnsafe(conversion())

    const counts = await Promise.all(
      users.map((user) => directAdminGrants(context.prisma, user.id)),
    )
    expect(counts).toEqual([1, 1, 1, 0])
    const granted = await context.prisma.roleBinding.findFirstOrThrow({
      where: { principalId: users[0]!.id },
    })
    expect(granted).toMatchObject({ principalType: 'user', scopeType: 'instance', scopeId: null })
  })

  it('rejouée, ou avec un accord déjà présent, elle ne crée aucun doublon', async () => {
    const existing = await flagged('existing', 'active', true)
    const fresh = await flagged('fresh', 'active', true)
    await grantInstanceAdmin(context.prisma, existing.id)

    await context.prisma.$executeRawUnsafe(conversion())
    await context.prisma.$executeRawUnsafe(conversion())

    expect(await directAdminGrants(context.prisma, existing.id)).toBe(1)
    expect(await directAdminGrants(context.prisma, fresh.id)).toBe(1)
  })

  it('insère les rôles système, sans clés en base', async () => {
    const roles = await context.prisma.role.findMany({ where: { isSystem: true } })

    expect(roles.map((role) => role.slug).sort()).toEqual([...SYSTEM_ROLE_SLUGS].sort())
    expect(roles.every((role) => role.keys.length === 0)).toBe(true)
    expect(Object.fromEntries(roles.map((role) => [role.slug, role.scope]))).toEqual({
      'instance-admin': 'instance',
      'project-creator': 'instance',
      'project-viewer': 'project',
      'project-member': 'project',
      'project-lead': 'project',
      'project-admin': 'project',
      'space-creator': 'instance',
      'space-viewer': 'space',
      'space-member': 'space',
      'space-admin': 'space',
    })
  })

  it("le modèle refuse un accord d'instance en double, un accord incohérent et ne garde pas les accords d'un compte ou groupe supprimé", async () => {
    const user = await flagged('model', 'active', false)
    await grantInstanceAdmin(context.prisma, user.id)
    const role = await context.prisma.role.findUniqueOrThrow({ where: { slug: 'instance-admin' } })

    await expect(grantInstanceAdmin(context.prisma, user.id)).rejects.toThrow()
    await expect(
      context.prisma.roleBinding.create({
        data: {
          principalType: 'user',
          principalId: user.id,
          roleId: role.id,
          scopeType: 'project',
        },
      }),
    ).rejects.toThrow()

    const group = await context.prisma.group.create({ data: { name: 'flag-group' } })
    await context.prisma.roleBinding.create({
      data: {
        principalType: 'group',
        principalId: group.id,
        roleId: role.id,
        scopeType: 'instance',
      },
    })
    await context.prisma.group.delete({ where: { id: group.id } })
    await context.prisma.user.delete({ where: { id: user.id } })

    expect(
      await context.prisma.roleBinding.count({
        where: { principalId: { in: [group.id, user.id] } },
      }),
    ).toBe(0)
  })
})
