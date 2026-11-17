import { readFileSync } from 'node:fs'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { IssueWriteRepo } from '../../src/issues/issue-write.repo.js'
import { isRankKey } from '../../src/planning/rank/rank-key.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { readTicket, ticket } from '../support/planning.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@rank.example.test'
const KEYS = ['RNK']

describe('planification : rang des tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
    await purgeTickets(context, SUFFIX, KEYS)
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (count = 0): Promise<Awaited<ReturnType<typeof ticket>>[]> => {
    world = await seedTicketWorld(context, SUFFIX, 'RNK')
    const created = []
    for (let i = 0; i < count; i += 1) {
      created.push(await ticket(context, world, { title: `T${i + 1}` }))
    }

    return created
  }
  const rank = (body: object, who = world.lead) =>
    send(context, who, 'post', `${world.base}/issues/rank`, body)
  /** Les numéros des tickets du projet dans l'ordre du rang. */
  const order = async (): Promise<number[]> =>
    (
      await context.prisma.issue.findMany({
        where: { projectId: world.projectId },
        orderBy: { rank: 'asc' },
        select: { number: true },
      })
    ).map((row) => row.number)

  it('un nouveau ticket prend le dernier rang du projet', async () => {
    const created = await seed(4)

    const ranks = created.map((issue) => issue.rank)

    expect(ranks.every(isRankKey)).toBe(true)
    expect([...ranks].sort()).toEqual(ranks)
    expect(new Set(ranks).size).toBe(4)
    expect(await order()).toEqual([1, 2, 3, 4])
  })

  it('place un ticket avant, après un autre, en haut ou en bas, et la version monte', async () => {
    const [one, two, three, four] = await seed(4)
    if (one === undefined || two === undefined || three === undefined || four === undefined) {
      throw new Error('seed')
    }

    const before = await rank({ issueId: four.id, version: 1, before: two.id })
    const after = await rank({ issueId: one.id, version: 1, after: two.id })
    const top = await rank({ issueId: three.id, version: 1, at: 'top' })
    const bottom = await rank({ issueId: top.body.id, version: top.body.version, at: 'bottom' })

    expect([before.status, after.status, top.status, bottom.status]).toEqual([200, 200, 200, 200])
    expect(before.body.version).toBe(2)
    expect(await order()).toEqual([4, 2, 1, 3])
  })

  it('refuse sans issue.edit.any, un ticket de repère inconnu ou le ticket lui-même, et une place absente ou double', async () => {
    const [one, two] = await seed(2)
    if (one === undefined || two === undefined) {
      throw new Error('seed')
    }
    const body = { issueId: one.id, version: 1 }
    const unknown = '00000000-0000-7000-8000-000000000009'

    const responses = await Promise.all([
      rank({ ...body, at: 'top' }, world.member),
      rank({ ...body, before: unknown }),
      rank({ ...body, after: one.id }),
      rank(body),
      rank({ ...body, before: two.id, at: 'top' }),
      rank({ issueId: unknown, version: 1, at: 'top' }),
    ])

    expect(responses.map((response) => response.status)).toEqual([403, 400, 400, 400, 400, 404])
    expect(await order()).toEqual([1, 2])
  })

  it('une version périmée répond 409 stale avec le ticket courant, sans rien changer', async () => {
    const [one, two] = await seed(2)
    if (one === undefined || two === undefined) {
      throw new Error('seed')
    }
    await send(context, world.admin, 'patch', `${world.base}/issues/${one.number}`, {
      version: 1,
      title: 'Changé',
    })

    const stale = await rank({ issueId: one.id, version: 1, after: two.id })

    expect([stale.status, stale.body.reason]).toEqual([409, 'stale'])
    expect(stale.body.current).toMatchObject({ id: one.id, version: 2, title: 'Changé' })
    expect(await order()).toEqual([1, 2])
  })

  it('la liste se trie par rang et par points, avec curseur', async () => {
    const [one, two, three] = await seed(3)
    if (one === undefined || two === undefined || three === undefined) {
      throw new Error('seed')
    }
    await rank({ issueId: three.id, version: 1, at: 'top' })
    for (const [issue, points] of [
      [one, 8],
      [two, 3],
    ] as const) {
      await send(context, world.admin, 'patch', `${world.base}/issues/${issue.number}`, {
        version: 1,
        points,
      })
    }
    const page = async (sort: string, order: string, cursor?: string) =>
      (
        await send(
          context,
          world.member,
          'get',
          `${world.base}/issues?sort=${sort}&order=${order}&limit=2${cursor === undefined ? '' : `&cursor=${cursor}`}`,
        )
      ).body

    const byRank = await page('rank', 'asc')
    const rest = await page('rank', 'asc', byRank.nextCursor)
    const byPoints = await page('points', 'asc')
    const byPointsRest = await page('points', 'asc', byPoints.nextCursor)
    const byPointsDesc = await page('points', 'desc')

    const numbers = (body: { issues: { number: number }[] }): number[] =>
      body.issues.map((row) => row.number)
    expect([...numbers(byRank), ...numbers(rest)]).toEqual([3, 1, 2])
    expect([...numbers(byPoints), ...numbers(byPointsRest)]).toEqual([2, 1, 3])
    expect(numbers(byPointsDesc)).toEqual([1, 2])
    expect(rest.nextCursor).toBeNull()
  })

  it("l'ordre des octets de la base est celui de JavaScript, sur des rangs en chiffres, majuscules et minuscules", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'RNK')
    const type = await context.prisma.issueType.findFirstOrThrow({
      where: { projectId: world.projectId, isEpic: false },
    })
    const writes = context.app.get(IssueWriteRepo)
    for (let i = 0; i < 140; i += 1) {
      await writes.create(world.projectId, {
        typeId: type.id,
        title: `T${i}`,
        description: null,
        priority: 'medium',
        assigneeId: null,
        parentId: null,
        dueDate: null,
        labels: [],
        reporterId: world.member.id,
      })
    }

    const ranks = (
      await context.prisma.issue.findMany({
        where: { projectId: world.projectId },
        orderBy: { rank: 'asc' },
        select: { rank: true },
      })
    ).map((row) => row.rank)

    expect(ranks).toHaveLength(140)
    expect(ranks).toEqual([...ranks].sort())
    expect(new Set(ranks).size).toBe(140)
    expect(Math.max(...ranks.map((entry) => entry.length))).toBeLessThanOrEqual(4)
  })

  it('des classements simultanés au même endroit donnent des rangs distincts', async () => {
    const created = await seed(8)
    const anchor = created[0]
    if (anchor === undefined) {
      throw new Error('seed')
    }

    const results = await Promise.all(
      created.slice(1).map((issue) => rank({ issueId: issue.id, version: 1, before: anchor.id })),
    )

    expect(results.map((result) => result.status)).toEqual(Array(7).fill(200))
    const ranks = (
      await context.prisma.issue.findMany({
        where: { projectId: world.projectId },
        select: { rank: true },
      })
    ).map((row) => row.rank)
    expect(new Set(ranks).size).toBe(8)
    expect((await order())[7]).toBe(1)
  })

  it('un ticket inséré sans rang en reçoit un au premier classement, après les autres', async () => {
    const [one] = await seed(1)
    if (one === undefined) {
      throw new Error('seed')
    }
    const type = await context.prisma.issueType.findFirstOrThrow({
      where: { projectId: world.projectId, isEpic: false },
    })
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId },
    })
    await context.prisma.projectIssueCounter.update({
      where: { projectId: world.projectId },
      data: { lastNumber: 9 },
    })
    for (const number of [8, 9]) {
      await context.prisma.issue.create({
        data: {
          projectId: world.projectId,
          number,
          typeId: type.id,
          statusId: status.id,
          title: `Brut ${number}`,
        },
      })
    }

    const moved = await rank({ issueId: one.id, version: 1, at: 'bottom' })

    expect(moved.status).toBe(200)
    const rows = await context.prisma.issue.findMany({
      where: { projectId: world.projectId },
      orderBy: { rank: 'asc' },
      select: { number: true, rank: true },
    })
    expect(rows.every((row) => isRankKey(row.rank))).toBe(true)
    expect(rows.map((row) => row.number)).toEqual([8, 9, 1])
  })

  it('la migration donne aux tickets existants un rang dans l ordre des numéros, que les nouveaux prolongent', async () => {
    await seed(0)
    const type = await context.prisma.issueType.findFirstOrThrow({
      where: { projectId: world.projectId, isEpic: false },
    })
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId },
    })
    // Insérés dans le désordre, sans rang : l'état d'avant la migration.
    for (const number of [3, 1, 2]) {
      await context.prisma.issue.create({
        data: {
          projectId: world.projectId,
          number,
          typeId: type.id,
          statusId: status.id,
          title: `Ancien ${number}`,
        },
      })
    }
    await context.prisma.projectIssueCounter.update({
      where: { projectId: world.projectId },
      data: { lastNumber: 3 },
    })
    const sql = readFileSync(
      new URL('../../prisma/migrations/20261117140000_planning/migration.sql', import.meta.url),
      'utf8',
    )
    const backfill = sql
      .slice(sql.indexOf('UPDATE "issue"'))
      .replace(
        'WHERE i."id" = r."id"',
        `WHERE i."id" = r."id" AND i."project_id" = '${world.projectId}'::uuid`,
      )

    await context.prisma.$executeRawUnsafe(backfill)
    const next = await ticket(context, world, { title: 'Nouveau' })

    const rows = await context.prisma.issue.findMany({
      where: { projectId: world.projectId },
      orderBy: { rank: 'asc' },
      select: { number: true, rank: true },
    })
    expect(rows.map((row) => row.number)).toEqual([1, 2, 3, 4])
    expect(rows.every((row) => isRankKey(row.rank))).toBe(true)
    expect(next.rank > (rows[2]?.rank ?? '')).toBe(true)
    expect((await readTicket(context, world, 1)).rank).toBe(rows[0]?.rank)
  })
})
