import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { purgePeople, withInstanceRole } from '../support/people.js'
import {
  grantToServiceAccount,
  issueToken,
  purgeServiceAccounts,
  seedServiceAccount,
  v1,
} from '../support/service-accounts.js'
import { seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@v1filters.example.test'
const OLD = new Date('2020-01-01T00:00:00.000Z')

describe('API publique : filtres et tris de la liste des tickets', () => {
  let context: AccountsContext
  let world: TicketWorld
  let token: string
  const keys: Record<'todo' | 'doing' | 'doingLate' | 'done', string> = {
    todo: '',
    doing: '',
    doingLate: '',
    done: '',
  }

  const create = async (title: string, extra: object, statusId?: string): Promise<string> => {
    const created = await v1(context, 'post', '/projects/FILT1/tickets', token).send({
      typeId: world.types['Tâche'],
      title,
      ...extra,
    })
    expect(created.status).toBe(201)
    if (statusId !== undefined) {
      await context.prisma.issue.update({
        where: { id: created.body.id as string },
        data: { statusId },
      })
    }

    return created.body.key as string
  }

  const list = async (query: string): Promise<string[]> => {
    const result = await v1(context, 'get', `/tickets?project=FILT1&${query}`, token)
    expect(result.status).toBe(200)

    return (result.body.items as { key: string }[]).map((item) => item.key)
  }

  const sorted = async (query: string): Promise<string[]> => (await list(query)).sort()

  beforeAll(async () => {
    context = await createAccountsApp()
    world = await seedTicketWorld(context, SUFFIX, 'FILT1')
    const admin = await withInstanceRole(context, `root${SUFFIX}`, 'instance-admin')
    const account = await seedServiceAccount(context, admin.id, 'filters')
    await grantToServiceAccount(context, account, 'project-lead', { projectId: world.projectId })
    token = (await issueToken(context, admin.id, account)).token
    keys.todo = await create('Alpha', { dueDate: '2026-01-10', priority: 'low' })
    keys.doing = await create(
      'Bêta',
      { dueDate: '2026-03-10', priority: 'highest' },
      world.statuses['En cours'],
    )
    keys.doingLate = await create('Gamma', { dueDate: '2026-02-10' }, world.statuses['En cours'])
    keys.done = await create('Delta', {}, world.statuses['Terminé'])
    const done = await context.prisma.issue.findFirstOrThrow({
      where: { project: { key: 'FILT1' }, number: Number(keys.done.split('-')[1]) },
    })
    await context.prisma.issue.update({ where: { id: done.id }, data: { updatedAt: OLD } })
  })

  afterAll(async () => {
    await purgeServiceAccounts(context)
    await purgePeople(context, SUFFIX, ['FILT1'])
    await flushTestValkey(context.valkey.client)
    await context.app.close()
  })

  it('filtre par nom de statut, sans égard à la casse, et le mêle aux identifiants', async () => {
    expect(await sorted('status=en%20cours')).toEqual([keys.doing, keys.doingLate].sort())
    expect(await sorted('status=EN%20COURS&status=Terminé')).toEqual(
      [keys.doing, keys.doingLate, keys.done].sort(),
    )
    expect(await sorted(`status=${world.statuses['Terminé']}&status=en%20cours`)).toEqual(
      [keys.doing, keys.doingLate, keys.done].sort(),
    )
    expect(await sorted(`status=${world.statuses['Terminé']}`)).toEqual([keys.done])
    expect(await sorted('status=inconnu')).toEqual([])
  })

  it('filtre par catégorie de statut, seule ou répétée', async () => {
    expect(await sorted('category=done')).toEqual([keys.done])
    expect(await sorted('category=todo&category=done')).toEqual([keys.todo, keys.done].sort())
    expect(await sorted('category=in_progress')).toEqual([keys.doing, keys.doingLate].sort())
    expect(await sorted('category=in_progress&status=Terminé')).toEqual([])
    expect((await v1(context, 'get', '/tickets?category=bloque', token)).status).toBe(400)
  })

  it('filtre les tickets non modifiés depuis un instant, strictement', async () => {
    const before = encodeURIComponent(new Date('2021-01-01T00:00:00.000Z').toISOString())
    expect(await list(`updatedBefore=${before}`)).toEqual([keys.done])
    expect(await list(`updatedBefore=${encodeURIComponent(OLD.toISOString())}`)).toEqual([])
    expect((await v1(context, 'get', '/tickets?updatedBefore=hier', token)).status).toBe(400)
  })

  it('filtre par échéance, bornes comprises', async () => {
    expect(await sorted('dueBefore=2026-02-10')).toEqual([keys.todo, keys.doingLate].sort())
    expect(await sorted('dueAfter=2026-02-10')).toEqual([keys.doing, keys.doingLate].sort())
    expect(await sorted('dueAfter=2026-01-15&dueBefore=2026-03-01')).toEqual([keys.doingLate])
    expect((await v1(context, 'get', '/tickets?dueBefore=demain', token)).status).toBe(400)
  })

  it('trie par numéro, échéance, priorité et création, dans les deux sens', async () => {
    const byNumber = [keys.todo, keys.doing, keys.doingLate, keys.done]
    expect(await list('sort=number&order=asc')).toEqual(byNumber)
    expect(await list('sort=number&order=desc')).toEqual([...byNumber].reverse())
    expect(await list('sort=created&order=asc')).toEqual(byNumber)
    expect((await list('sort=dueDate&order=asc')).slice(0, 3)).toEqual([
      keys.todo,
      keys.doingLate,
      keys.doing,
    ])
    expect((await list('sort=priority&order=desc'))[0]).toBe(keys.doing)
    expect((await list('sort=priority&order=asc'))[0]).not.toBe(keys.doing)
    expect((await list('sort=updated'))[3]).toBe(keys.done)
    expect((await v1(context, 'get', '/tickets?sort=rank', token)).status).toBe(400)
    expect((await v1(context, 'get', '/tickets?order=up', token)).status).toBe(400)
  })

  it('pagine sous un tri choisi, et refuse un curseur émis pour un autre tri', async () => {
    const first = await v1(
      context,
      'get',
      '/tickets?project=FILT1&sort=number&order=asc&limit=3',
      token,
    )
    expect(first.status).toBe(200)
    const cursor = encodeURIComponent(first.body.nextCursor as string)
    const next = await v1(
      context,
      'get',
      `/tickets?project=FILT1&sort=number&order=asc&limit=3&cursor=${cursor}`,
      token,
    )
    const other = await v1(
      context,
      'get',
      `/tickets?project=FILT1&sort=created&order=asc&cursor=${cursor}`,
      token,
    )

    expect((first.body.items as unknown[]).length).toBe(3)
    expect((next.body.items as { key: string }[]).map((item) => item.key)).toEqual([keys.done])
    expect(other.status).toBe(400)
  })
})
