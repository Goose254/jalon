import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import type { Person } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@time.example.test'
const OTHER_SUFFIX = '@time-b.example.test'
const KEYS = ['TTA', 'TTB']

/** Aujourd'hui dans un fuseau, `AAAA-MM-JJ`. */
const todayIn = (timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const shift = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

type Entry = { id: string; minutes: number; note: string; author: { displayName: string } | null }

describe('suivi du temps : saisies, confidentialité et estimation', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await purgeTickets(context, OTHER_SUFFIX, [])
    await flushTestValkey(context.valkey.client)
  })

  const enable = async (on = true): Promise<void> => {
    const response = await send(context, world.admin, 'patch', world.base, {
      timeTrackingEnabled: on,
    })
    expect(response.status).toBe(200)
    expect(response.body.timeTrackingEnabled).toBe(on)
  }
  /** Un ticket déclaré par le membre ; son numéro. */
  const ticket = async (body: Record<string, unknown> = {}): Promise<number> =>
    (await createIssue(context, world, world.member, body)).body.number as number
  const time = (number: number, suffix = ''): string =>
    `${world.base}/issues/${String(number)}/time${suffix}`
  const log = (who: Person, number: number, body: Record<string, unknown>) =>
    send(context, who, 'post', time(number, '/entries'), {
      workedOn: todayIn('Europe/Paris'),
      ...body,
    })
  const read = (who: Person, number: number) => send(context, who, 'get', time(number))

  it('un projet sans suivi refuse tout, et le couper cache le temps sans le supprimer', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    const number = await ticket()
    const project = await send(context, world.member, 'get', world.base)
    expect(project.body.timeTrackingEnabled).toBe(false)

    expect((await read(world.member, number)).status).toBe(409)
    expect((await read(world.member, number)).body.reason).toBe('time_tracking_disabled')
    expect((await log(world.member, number, { minutes: 30 })).status).toBe(409)
    expect(
      (await send(context, world.lead, 'put', time(number, '/estimate'), { minutes: 60 })).status,
    ).toBe(409)

    await enable()
    expect((await log(world.member, number, { minutes: 30 })).status).toBe(201)
    await enable(false)
    expect((await read(world.member, number)).status).toBe(409)
    expect(
      await context.prisma.workLog.count({ where: { issue: { projectId: world.projectId } } }),
    ).toBe(1)
    // Seul qui gère les réglages du projet change le suivi.
    expect(
      (await send(context, world.lead, 'patch', world.base, { timeTrackingEnabled: true })).status,
    ).toBe(403)
  })

  it('chacun saisit, modifie et supprime ses saisies ; un membre ne voit que les siennes, mais toutes les sommes', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()

    const mine = await log(world.member, number, { minutes: 30, note: '  Analyse  ' })
    expect(mine.status).toBe(201)
    expect(mine.body).toMatchObject({ minutes: 30, note: 'Analyse', editable: true })
    const other = await log(world.otherMember, number, { minutes: 45, note: 'Secret' })
    await log(world.lead, number, { minutes: 60 })

    const member = (await read(world.member, number)).body
    expect(member.scope).toBe('own')
    expect(member.own).toEqual({
      estimateMinutes: null,
      loggedMinutes: 135,
      remainingMinutes: null,
    })
    expect(member.entries.map((entry: Entry) => entry.minutes)).toEqual([30])
    expect(JSON.stringify(member)).not.toContain('Secret')

    const lead = (await read(world.lead, number)).body
    expect(lead.scope).toBe('all')
    expect(lead.entries).toHaveLength(3)
    expect(lead.entries.every((entry: { editable: boolean }) => entry.editable)).toBe(true)

    // L'entrée d'un autre est introuvable pour un membre ; le responsable la change, et son geste est audité.
    const entry = (suffix: string) => time(number, `/entries/${suffix}`)
    expect(
      (await send(context, world.member, 'patch', entry(other.body.id), { minutes: 5 })).status,
    ).toBe(404)
    expect((await send(context, world.member, 'delete', entry(other.body.id))).status).toBe(404)
    const moderated = await send(context, world.lead, 'patch', entry(other.body.id), {
      minutes: 50,
    })
    expect(moderated.status).toBe(200)
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'time.update', targetId: other.body.id },
      }),
    ).toBe(1)

    const edited = await send(context, world.member, 'patch', entry(mine.body.id), {
      note: 'Revue',
    })
    expect(edited.body).toMatchObject({ minutes: 30, note: 'Revue' })
    expect((await send(context, world.member, 'delete', entry(mine.body.id))).status).toBe(204)
    expect((await read(world.member, number)).body.entries).toEqual([])
    expect((await read(world.member, number)).body.own.loggedMinutes).toBe(110)
  })

  it('le lecteur ne saisit pas ; qui ne lit pas le projet, ou un ticket d un autre projet, reçoit 404', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()
    const first = world
    const second = await seedTicketWorld(context, OTHER_SUFFIX, 'TTB')
    for (let i = 0; i < 3; i += 1) {
      await createIssue(context, second, second.member)
    }

    expect((await log(first.viewer, number, { minutes: 30 })).status).toBe(403)
    expect((await read(first.viewer, number)).status).toBe(200)
    expect((await read(first.outsider, number)).status).toBe(404)
    expect((await read(second.admin, number)).status).toBe(404)
    expect((await read(first.member, 3)).status).toBe(404)
  })

  it('refuse une durée nulle ou de plus de 24 h, une note trop longue, une date future ou trop ancienne', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()
    const today = todayIn('Europe/Paris')

    for (const body of [
      { minutes: 0 },
      { minutes: 1441 },
      { minutes: 1.5 },
      { minutes: 30, note: 'x'.repeat(501) },
      { minutes: 30, workedOn: '2026-02-30' },
      { minutes: 30, extra: true },
    ]) {
      expect((await log(world.member, number, body)).status, JSON.stringify(body)).toBe(400)
    }
    expect((await log(world.member, number, { minutes: 1440 })).status).toBe(201)
    const future = await log(world.member, number, { minutes: 30, workedOn: shift(today, 2) })
    expect(future.body.reason).toBe('time_date_future')
    const old = await log(world.member, number, { minutes: 30, workedOn: shift(today, -91) })
    expect(old.body.reason).toBe('time_entry_locked')
    expect(
      (await log(world.lead, number, { minutes: 30, workedOn: shift(today, -91) })).status,
    ).toBe(201)

    // Une saisie ancienne du membre ne se change plus que par la gestion.
    const issue = await context.prisma.issue.findFirstOrThrow({
      where: { projectId: world.projectId, number },
    })
    const stale = await context.prisma.workLog.create({
      data: {
        issueId: issue.id,
        userId: world.member.id,
        workedOn: new Date(`${shift(today, -120)}T00:00:00Z`),
        minutes: 10,
      },
    })
    const path = time(number, `/entries/${stale.id}`)
    expect((await send(context, world.member, 'patch', path, { minutes: 20 })).body.reason).toBe(
      'time_entry_locked',
    )
    expect((await send(context, world.member, 'delete', path)).status).toBe(409)
    const own = (await read(world.member, number)).body.entries.find(
      (entry: Entry) => entry.id === stale.id,
    )
    expect(own.editable).toBe(false)
    expect((await send(context, world.lead, 'delete', path)).status).toBe(204)
  })

  it("le jour d'aujourd'hui est celui du fuseau de la personne", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()
    await context.prisma.user.update({
      where: { id: world.member.id },
      data: { timeZone: 'Pacific/Kiritimati' },
    })
    await context.prisma.user.update({
      where: { id: world.otherMember.id },
      data: { timeZone: 'Pacific/Pago_Pago' },
    })
    const ahead = todayIn('Pacific/Kiritimati')

    expect((await read(world.member, number)).body.today).toBe(ahead)
    expect((await read(world.otherMember, number)).body.today).toBe(todayIn('Pacific/Pago_Pago'))
    expect((await log(world.member, number, { minutes: 30, workedOn: ahead })).status).toBe(201)
    expect(
      (await log(world.member, number, { minutes: 30, workedOn: shift(ahead, 1) })).status,
    ).toBe(409)
    expect(
      (await log(world.otherMember, number, { minutes: 30, workedOn: ahead })).body.reason,
    ).toBe('time_date_future')
  })

  it("l'estimation suit la modification du ticket ou la gestion, avec son historique", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()
    const estimate = (who: Person, minutes: number | null) =>
      send(context, who, 'put', time(number, '/estimate'), { minutes })

    expect((await estimate(world.otherMember, 60)).status).toBe(403)
    expect((await estimate(world.viewer, 60)).status).toBe(403)
    const set = await estimate(world.member, 120)
    expect(set.status).toBe(200)
    expect(set.body.own).toEqual({ estimateMinutes: 120, loggedMinutes: 0, remainingMinutes: 120 })
    await log(world.member, number, { minutes: 150 })
    expect((await read(world.member, number)).body.own.remainingMinutes).toBe(0)
    expect((await estimate(world.lead, null)).body.own.estimateMinutes).toBeNull()
    expect((await estimate(world.lead, -1)).status).toBe(400)

    const history = (
      await send(context, world.member, 'get', `${world.base}/issues/${String(number)}/history`)
    ).body.changes as { field: string; before: unknown; after: unknown }[]
    expect(
      history
        .filter((change) => change.field === 'timeEstimate')
        .map((change) => [change.before, change.after]),
    ).toEqual([
      [null, 120],
      [120, null],
    ])
  })

  it("l'historique dit le geste sans durée ni note, et ne nomme l'auteur d'une saisie qu'à lui et au rapport", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const number = await ticket()
    await log(world.member, number, { minutes: 30, note: 'Ma note' })
    const other = await log(world.otherMember, number, { minutes: 45, note: 'Note privée' })
    await send(context, world.otherMember, 'delete', time(number, `/entries/${other.body.id}`))

    type Change = { field: string; before: unknown; after: unknown; actor: { id: string } | null }
    const history = async (who: Person): Promise<Change[]> =>
      (
        (await send(context, who, 'get', `${world.base}/issues/${String(number)}/history`)).body
          .changes as Change[]
      ).filter((change) => change.field === 'timeLog')

    const member = await history(world.member)
    expect(member.map((change) => [change.after, change.actor?.id ?? null])).toEqual([
      ['added', world.member.id],
      ['added', null],
      ['deleted', null],
    ])
    expect(JSON.stringify(member)).not.toMatch(/Note privée|minutes/)
    expect((await history(world.lead)).map((change) => change.actor?.id)).toEqual([
      world.member.id,
      world.otherMember.id,
      world.otherMember.id,
    ])
  })

  it('un parent montre ses sommes et celles de ses sous-tâches ; supprimer un ticket supprime ses saisies', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'TTA')
    await enable()
    const parent = await ticket()
    const parentId = (
      await context.prisma.issue.findFirstOrThrow({
        where: { projectId: world.projectId, number: parent },
      })
    ).id
    const first = await ticket({ typeId: world.types['Sous-tâche'], parentId })
    const second = await ticket({ typeId: world.types['Sous-tâche'], parentId })
    for (const [number, minutes] of [
      [parent, 120],
      [first, 60],
      [second, 30],
    ] as const) {
      await send(context, world.lead, 'put', time(number, '/estimate'), { minutes })
    }
    await log(world.member, parent, { minutes: 30 })
    await log(world.member, first, { minutes: 20 })
    await log(world.lead, second, { minutes: 40 })

    const body = (await read(world.member, parent)).body
    expect(body.own).toEqual({ estimateMinutes: 120, loggedMinutes: 30, remainingMinutes: 90 })
    expect(body.subtasks).toEqual({
      count: 2,
      estimateMinutes: 90,
      loggedMinutes: 60,
      remainingMinutes: 30,
    })
    expect(body.total).toEqual({ estimateMinutes: 210, loggedMinutes: 90, remainingMinutes: 120 })
    expect((await read(world.member, first)).body.subtasks).toBeNull()

    // Une personne retirée du projet garde ses saisies, à son nom.
    await context.prisma.roleBinding.deleteMany({
      where: { principalId: world.member.id, scopeId: world.projectId },
    })
    const kept = (await read(world.lead, parent)).body.entries as Entry[]
    expect(kept.map((entry) => entry.author?.displayName)).toEqual([expect.any(String)])

    const firstId = (
      await context.prisma.issue.findFirstOrThrow({
        where: { projectId: world.projectId, number: first },
      })
    ).id
    expect(
      (await send(context, world.admin, 'delete', `${world.base}/issues/${String(first)}`)).status,
    ).toBe(204)
    expect(await context.prisma.workLog.count({ where: { issueId: firstId } })).toBe(0)
  })
})
