import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { adminInvite } from '../../src/cli/admin-invite.js'
import { UserRepo } from '../../src/identity/user.repo.js'
import { UserService } from '../../src/identity/user.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { clearInstanceAdmins, grantInstanceAdmin, grantRole } from '../support/authz.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@lastadmin.example.test'

describe('dernier administrateur : les accords comptent, par groupe aussi', () => {
  let context: AccountsContext
  let users: UserRepo

  beforeAll(async () => {
    context = await createAccountsApp()
    users = context.app.get(UserRepo)
  })

  afterAll(async () => {
    await context.app.close()
  })

  beforeEach(async () => {
    await clearInstanceAdmins(context.prisma)
  })

  afterEach(async () => {
    await context.prisma.user.deleteMany({ where: { email: { endsWith: SUFFIX } } })
    await context.prisma.group.deleteMany({ where: { name: { startsWith: 'lastadmin-' } } })
    await flushTestValkey(context.valkey.client)
  })

  const account = async (name: string, status: 'active' | 'invited' = 'active'): Promise<string> =>
    (
      await context.prisma.user.create({
        data: { email: `${name}${SUFFIX}`, displayName: name, status },
      })
    ).id

  /** Groupe qui porte le rôle d'administrateur de l'instance, avec ces comptes pour membres. */
  const adminGroup = async (name: string, members: string[]): Promise<void> => {
    const group = await context.prisma.group.create({ data: { name: `lastadmin-${name}` } })
    for (const userId of members) {
      await context.prisma.groupMember.create({ data: { groupId: group.id, userId } })
    }
    await grantRole(context.prisma, { type: 'group', id: group.id }, 'instance-admin')
  }

  const statusOf = async (id: string): Promise<string> =>
    (await context.prisma.user.findUniqueOrThrow({ where: { id } })).status

  it("l'administrateur par groupe est le dernier : il ne peut pas être désactivé", async () => {
    const member = await account('member')
    await adminGroup('only', [member])

    const result = await users.changeAccess(member, { status: 'deactivated' })

    expect(result.kind).toBe('last_admin')
    expect(await statusOf(member)).toBe('active')
  })

  it('rétrograder un compte retire son accord direct, pas celui de son groupe : il reste administrateur', async () => {
    const both = await account('both')
    await grantInstanceAdmin(context.prisma, both)
    await adminGroup('shared', [both])

    const result = await users.changeAccess(both, { isInstanceAdmin: false })

    expect(result).toMatchObject({ kind: 'changed', user: { isInstanceAdmin: true } })
  })

  it('rétrograder le seul administrateur direct est refusé, même si un groupe sans membre actif porte le rôle', async () => {
    const direct = await account('direct')
    const sleeper = await account('sleeper', 'invited')
    await grantInstanceAdmin(context.prisma, direct)
    await adminGroup('inactive', [sleeper])

    const result = await users.changeAccess(direct, { isInstanceAdmin: false })

    expect(result.kind).toBe('last_admin')
  })

  it("laisse partir un administrateur direct tant qu'un administrateur par groupe reste, puis protège le dernier", async () => {
    const direct = await account('direct')
    const viaGroup = await account('via-group')
    await grantInstanceAdmin(context.prisma, direct)
    await adminGroup('keeper', [viaGroup])

    const first = await users.changeAccess(direct, { status: 'deactivated' })
    const second = await users.changeAccess(viaGroup, { status: 'deactivated' })

    expect([first.kind, second.kind]).toEqual(['changed', 'last_admin'])
    expect(await statusOf(viaGroup)).toBe('active')
  })

  it('trois administrateurs désactivés en même temps : deux passent, le dernier est refusé', async () => {
    const direct = await account('direct')
    const second = await account('second')
    const viaGroup = await account('via-group')
    await grantInstanceAdmin(context.prisma, direct)
    await grantInstanceAdmin(context.prisma, second)
    await adminGroup('trio', [viaGroup])

    const results = await Promise.all(
      [direct, second, viaGroup].map((id) => users.changeAccess(id, { status: 'deactivated' })),
    )

    expect(results.map((result) => result.kind).sort()).toEqual([
      'changed',
      'changed',
      'last_admin',
    ])
    expect(await context.app.get(UserService).hasActiveInstanceAdmin()).toBe(true)
  })

  it("promouvoir puis rétrograder en parallèle ne laisse jamais l'instance sans administrateur", async () => {
    const first = await account('first')
    const second = await account('second')
    await grantInstanceAdmin(context.prisma, first)

    await Promise.all([
      users.changeAccess(second, { isInstanceAdmin: true }),
      users.changeAccess(first, { isInstanceAdmin: false }),
    ])

    expect(await context.app.get(UserService).hasActiveInstanceAdmin()).toBe(true)
  })

  it('la commande du premier administrateur refuse quand un administrateur actif existe par un groupe', async () => {
    const member = await account('member')
    await adminGroup('cli', [member])
    const lines: string[] = []

    const code = await adminInvite(context.app, `first${SUFFIX}`, (line) => lines.push(line))

    expect(code).toBe(1)
    expect(lines.join('\n')).toMatch(/administrateur actif existe déjà/)
    expect(await context.prisma.user.count({ where: { email: `first${SUFFIX}` } })).toBe(0)
  })

  it("la commande du premier administrateur passe quand le groupe n'a que des membres inactifs", async () => {
    const invited = await account('invited', 'invited')
    await adminGroup('cli-inactive', [invited])

    const code = await adminInvite(context.app, `first${SUFFIX}`, () => undefined)

    expect(code).toBe(0)
  })
})
