import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { TimeReportRepo } from '../../src/time-tracking/time-report.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { countingClient } from '../support/query-count.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@time-report.example.test'
const KEYS = ['TRA']

type Row = {
  key: string
  minutes: number
  estimateMinutes?: number | null
  [name: string]: unknown
}

describe('suivi du temps : rapport et export', () => {
  let context: AccountsContext
  let world: TicketWorld
  /** Identifiants des tickets semés, par nom. */
  let ids: Record<'epic' | 'story' | 'subtask' | 'loose', { id: string; number: number }>

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const issue = async (body: Record<string, unknown>): Promise<{ id: string; number: number }> => {
    const created = await createIssue(context, world, world.lead, body)

    return { id: created.body.id as string, number: created.body.number as number }
  }
  const entry = (who: Person, ticketId: string, workedOn: string, minutes: number, note = '') =>
    context.prisma.workLog.create({
      data: {
        issueId: ticketId,
        userId: who.id,
        workedOn: new Date(`${workedOn}T00:00:00Z`),
        minutes,
        note,
      },
    })

  /**
   * Un epic, une story de l'epic et sa sous-tâche, un ticket hors epic ; du temps de part et d'autre d'une fin de
   * semaine qui est aussi une fin de mois (dimanche 29 et lundi 30 novembre, mardi 1er décembre 2026).
   */
  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'TRA')
    await send(context, world.admin, 'patch', world.base, { timeTrackingEnabled: true })
    const epic = await issue({ typeId: world.types['Epic'], title: 'Epic' })
    const story = await issue({ typeId: world.types['Story'], title: 'Story', parentId: epic.id })
    const subtask = await issue({
      typeId: world.types['Sous-tâche'],
      title: 'Sous',
      parentId: story.id,
    })
    const loose = await issue({ title: 'Seul' })
    ids = { epic, story, subtask, loose }
    for (const [ticketId, minutes] of [
      [story.id, 120],
      [subtask.id, 60],
      [loose.id, 30],
    ] as const) {
      await context.prisma.issue.update({
        where: { id: ticketId },
        data: { timeEstimateMinutes: minutes },
      })
    }
    await entry(world.member, story.id, '2026-11-29', 30)
    await entry(world.member, subtask.id, '2026-11-30', 45, '=SUM(A1:A9)')
    await entry(world.otherMember, loose.id, '2026-12-01', 60, 'Réunion, "client"')
    await entry(world.lead, epic.id, '2026-12-01', 15)
  }

  const report = (who: Person, query: string) =>
    send(context, who, 'get', `${world.base}/reports/time?${query}`)
  const rows = async (
    who: Person,
    group: string,
    from = '2026-11-01',
    to = '2026-12-31',
  ): Promise<Row[]> =>
    (await report(who, `from=${from}&to=${to}&group=${group}`)).body.rows as Row[]

  it('additionne par personne, ticket, epic et semaine, sur la période seulement', async () => {
    await seed()

    const people = await rows(world.lead, 'person')
    expect(people.map((row) => [row.key, row.minutes])).toEqual([
      [world.member.id, 75],
      [world.otherMember.id, 60],
      [world.lead.id, 15],
    ])
    const tickets = await rows(world.lead, 'ticket')
    expect(tickets.map((row) => [row['ticket'], row.minutes, row.estimateMinutes])).toEqual([
      [{ number: ids.loose.number, key: `TRA-${String(ids.loose.number)}`, title: 'Seul' }, 60, 30],
      [expect.objectContaining({ title: 'Sous' }), 45, 60],
      [expect.objectContaining({ title: 'Story' }), 30, 120],
      [expect.objectContaining({ title: 'Epic' }), 15, null],
    ])
    const epics = await rows(world.lead, 'epic')
    expect(epics.map((row) => [row.key, row.minutes, row.estimateMinutes])).toEqual([
      [ids.epic.id, 90, 180],
      ['none', 60, null],
    ])
    expect((await rows(world.lead, 'week')).map((row) => [row['week'], row.minutes])).toEqual([
      ['2026-11-23', 30],
      ['2026-11-30', 120],
    ])
    const december = await report(world.lead, 'from=2026-11-30&to=2026-12-01&group=week')
    expect(december.body).toMatchObject({ scope: 'all', totalMinutes: 120, group: 'week' })
  })

  it('sans project.time.report, le rapport ne compte que le temps de la personne', async () => {
    await seed()

    const own = await report(world.member, 'from=2026-11-01&to=2026-12-31&group=person')
    expect(own.body).toMatchObject({ scope: 'own', totalMinutes: 75 })
    expect(own.body.rows).toEqual([expect.objectContaining({ key: world.member.id, minutes: 75 })])
    expect((await rows(world.member, 'ticket')).map((row) => row.minutes)).toEqual([45, 30])
    expect(await rows(world.viewer, 'week')).toEqual([])
    expect((await report(world.outsider, 'from=2026-11-01&to=2026-12-31')).status).toBe(404)
  })

  it('refuse une période inversée ou trop longue, et un projet sans suivi', async () => {
    await seed()

    expect((await report(world.lead, 'from=2026-12-01&to=2026-11-01')).status).toBe(400)
    expect((await report(world.lead, 'from=2025-01-01&to=2026-01-02')).status).toBe(400)
    expect((await report(world.lead, 'from=2025-01-01&to=2026-01-01')).status).toBe(200)
    expect((await report(world.lead, 'from=2026-11-01&to=2026-11-30&group=month')).status).toBe(400)
    await send(context, world.admin, 'patch', world.base, { timeTrackingEnabled: false })
    expect((await report(world.lead, 'from=2026-11-01&to=2026-11-30')).body.reason).toBe(
      'time_tracking_disabled',
    )
    expect(
      (
        await send(
          context,
          world.lead,
          'get',
          `${world.base}/reports/time/export?from=2026-11-01&to=2026-11-30`,
        )
      ).status,
    ).toBe(409)
  })

  it("exporte en CSV pour le rapport seulement, neutralise les formules et audite l'export", async () => {
    await seed()
    const path = `${world.base}/reports/time/export?from=2026-11-01&to=2026-12-31`

    expect((await send(context, world.member, 'get', path)).status).toBe(403)
    const response = await send(context, world.lead, 'get', path)
    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/csv')
    expect(response.headers['content-disposition']).toContain('TRA-temps-2026-11-01-2026-12-31.csv')
    const lines = response.text
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n')
    expect(lines[0]).toBe('date,person,key,title,epic,minutes,hours,note')
    expect(lines).toHaveLength(5)
    expect(lines[1]).toBe(
      `2026-11-29,member,TRA-${String(ids.story.number)},Story,TRA-${String(ids.epic.number)},30,0.5,`,
    )
    expect(lines[2]).toContain(",45,0.75,'=SUM(A1:A9)")
    expect(lines.some((line) => line.endsWith(',60,1,"Réunion, ""client"""'))).toBe(true)
    const audit = await context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'time.export', targetId: world.projectId },
    })
    expect(audit.actorId).toBe(world.lead.id)
    expect(audit.data).toMatchObject({ from: '2026-11-01', to: '2026-12-31', rows: 4 })
  })

  it('chaque regroupement lit la base un nombre fixe de fois, quel que soit le volume', async () => {
    await seed()
    const { client, count } = countingClient(context)
    const repo = new TimeReportRepo(client)
    const range = { projectId: world.projectId, from: '2026-11-01', to: '2026-12-31' }
    const viewer = { userId: world.lead.id, seesAll: true }
    const measure = async (): Promise<number[]> => {
      const counts: number[] = []
      for (const run of [
        () => repo.byPerson(range, viewer),
        () => repo.byTicket(range, viewer, 'TRA'),
        () => repo.byEpic(range, viewer, 'TRA'),
        () => repo.byWeek(range, viewer),
      ]) {
        const before = count()
        await run()
        counts.push(count() - before)
      }

      return counts
    }

    const small = await measure()
    for (let i = 0; i < 6; i += 1) {
      const extra = await issue({
        title: `T${String(i)}`,
        parentId: ids.epic.id,
        typeId: world.types['Story'],
      })
      await entry(
        i % 2 === 0 ? world.member : world.viewer,
        extra.id,
        `2026-12-0${String(i + 2)}`,
        10 + i,
      )
    }
    expect(await measure()).toEqual(small)
    expect(small).toEqual([2, 1, 1, 1])
  })
})
