import { RECURRENCES_MAX } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { DAILY, recurrenceKit } from '../support/recurrences.js'
import type { RecurrenceKit } from '../support/recurrences.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@recurrences.example.test'
const KEYS = ['RCA', 'RCB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('tickets récurrents : écriture', () => {
  let context: AccountsContext
  let kit: RecurrenceKit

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

  const seed = async (): Promise<void> => {
    kit = await recurrenceKit(context, SUFFIX, 'RCA')
  }
  const admin = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    suffix: string,
    body?: Record<string, unknown>,
  ) => send(context, kit.kit.world.admin, method, kit.path(suffix), body)
  const audit = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({
      where: { action, data: { path: ['projectId'], equals: kit.kit.world.projectId } },
    })

  it("crée, lit, modifie, éteint et supprime une récurrence, avec un événement d'audit par écriture", async () => {
    await seed()
    const { world } = kit.kit
    const created = await kit.add({ name: '  Sauvegarde  ', labels: ['ops', 'OPS'] })
    const id = created.body.id as string
    expect(created.body).toEqual({
      id: expect.any(String),
      name: 'Sauvegarde',
      enabled: true,
      typeId: world.types['Tâche'],
      title: 'Vérifier la sauvegarde',
      description: null,
      priority: 'medium',
      labels: ['ops'],
      assignee: { to: 'nobody' },
      assigneeUser: null,
      dueDays: null,
      schedule: DAILY,
      waitForPrevious: false,
      nextRunAt: expect.stringMatching(/T09:00:00\.000Z$/),
      occurrences: 0,
      pausedAt: null,
      problems: [],
      lastRun: null,
    })
    expect(new Date(created.body.nextRunAt as string).getTime()).toBeGreaterThan(Date.now())
    expect((await admin('get', `/${id}`)).body).toEqual(created.body)

    const patched = await admin('patch', `/${id}`, {
      assignee: { to: 'user', userId: world.member.id },
      dueDays: 3,
      schedule: { ...DAILY, hour: 14, timeZone: 'Asia/Kolkata' },
    })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({
      name: 'Sauvegarde',
      assignee: { to: 'user', userId: world.member.id },
      assigneeUser: { id: world.member.id, displayName: expect.any(String) },
      dueDays: 3,
      nextRunAt: expect.stringMatching(/T08:30:00\.000Z$/),
    })

    const off = await admin('put', `/${id}/enabled`, { enabled: false })
    expect(off.body).toMatchObject({ enabled: false, nextRunAt: null })
    const on = await admin('put', `/${id}/enabled`, { enabled: true })
    expect(on.body.nextRunAt).toBe(patched.body.nextRunAt)

    expect((await admin('delete', `/${id}`)).status).toBe(204)
    for (const [method, suffix, body] of [
      ['get', `/${id}`, undefined],
      ['get', `/${UNKNOWN}/runs`, undefined],
      ['patch', `/${UNKNOWN}`, { name: 'Autre' }],
      ['put', `/${UNKNOWN}/enabled`, { enabled: true }],
      ['post', `/${UNKNOWN}/run`, undefined],
      ['delete', `/${UNKNOWN}`, undefined],
    ] as const) {
      expect((await admin(method, suffix, body)).status, `${method} ${suffix}`).toBe(404)
    }
    for (const action of ['create', 'update', 'enable', 'disable', 'delete']) {
      expect(await audit(`recurrence.${action}`), action).toBe(1)
    }
  })

  it('refuse ce que les schémas ne permettent pas', async () => {
    await seed()
    for (const body of [
      { name: '' },
      { name: 'a'.repeat(81) },
      { title: '' },
      { title: 'a'.repeat(256) },
      { dueDays: 366 },
      { dueDays: -1 },
      { assignee: { to: 'user' } },
      { assignee: { to: 'reporter' } },
      { description: { type: 'script' } },
      { schedule: { ...DAILY, timeZone: 'Mars/Olympus' } },
      { schedule: { ...DAILY, frequency: { kind: 'weekly', every: 1, weekdays: [] } } },
      { schedule: { ...DAILY, end: { kind: 'date', date: '2025-01-01' } } },
      { projectId: UNKNOWN },
    ]) {
      await kit.add(body, 400)
    }
    const id = (await kit.add()).body.id as string
    expect((await admin('patch', `/${id}`, {})).status).toBe(400)
    expect((await admin('patch', `/${id}`, { enabled: false })).status).toBe(400)
  })

  it('refuse une récurrence qui désigne ce que le projet n offre pas, avec les motifs', async () => {
    await seed()
    const { world } = kit.kit
    const other = await seedTicketWorld(context, `.b${SUFFIX}`, 'RCB')
    const problems = async (body: Record<string, unknown>): Promise<unknown> => {
      const refused = (await kit.add(body, 409)).body as { reason: string; problems: unknown }
      expect(refused.reason).toBe('recurrence_invalid')

      return refused.problems
    }

    expect(await problems({ typeId: other.types['Tâche'] })).toEqual(['type_missing'])
    expect(await problems({ typeId: world.types['Sous-tâche'] })).toEqual(['type_subtask'])
    expect(await problems({ assignee: { to: 'user', userId: world.outsider.id } })).toEqual([
      'member_unavailable',
    ])
    await context.prisma.project.update({ where: { id: world.projectId }, data: { leadId: null } })
    expect(await problems({ assignee: { to: 'lead' } })).toEqual(['no_lead'])
  })

  it('garde au plus le nombre maximal de récurrences par projet', async () => {
    await seed()
    const { projectId, types } = kit.kit.world
    await context.prisma.ticketRecurrence.createMany({
      data: Array.from({ length: RECURRENCES_MAX - 1 }, (_, index) => ({
        projectId,
        typeId: types['Tâche'],
        name: `Récurrence ${index}`,
        title: 'Titre',
        schedule: DAILY,
      })),
    })
    await kit.add()
    expect((await kit.add({}, 409)).body.reason).toBe('recurrence_limit')
    expect((await admin('get', '')).body.recurrences).toHaveLength(RECURRENCES_MAX)
  })

  it("ne lit ni ne change la récurrence d'un autre projet", async () => {
    await seed()
    const id = (await kit.add()).body.id as string
    const other = await seedTicketWorld(context, `.b${SUFFIX}`, 'RCB')
    const base = `${other.base}/recurrences/${id}`

    expect((await send(context, other.admin, 'get', base)).status).toBe(404)
    expect((await send(context, other.admin, 'patch', base, { name: 'Autre' })).status).toBe(404)
    expect((await send(context, other.admin, 'post', `${base}/run`)).status).toBe(404)
    expect((await send(context, other.admin, 'delete', base)).status).toBe(404)
    expect((await kit.row(id)).name).toBe('Sauvegarde')
  })

  it('crée un ticket à la demande sans toucher au calendrier, même éteinte', async () => {
    await seed()
    const { world } = kit.kit
    const id = (
      await kit.add({ assignee: { to: 'user', userId: world.member.id }, enabled: false })
    ).body.id as string
    const before = await kit.row(id)
    const answer = await admin('post', `/${id}/run`)
    expect(answer.status).toBe(201)
    expect(answer.body).toEqual({ issue: { key: 'RCA-1', number: 1 } })
    expect(await kit.row(id)).toEqual(before)
    expect(await kit.runs(id)).toMatchObject([
      { occurrence: null, outcome: 'created', reason: null, issue: { key: 'RCA-1', number: 1 } },
    ])
    expect((await admin('get', `/${id}`)).body.lastRun.outcome).toBe('created')
    expect(await audit('recurrence.run_now')).toBe(1)
    expect(
      await context.prisma.notification.count({ where: { recipientId: world.member.id } }),
    ).toBe(1)

    for (let attempt = 1; attempt < 20; attempt += 1) {
      expect((await admin('post', `/${id}/run`)).status).toBe(201)
    }
    expect((await admin('post', `/${id}/run`)).status).toBe(429)
    expect(await kit.titles()).toHaveLength(20)
  })

  it("refuse une création à la demande dans un projet archivé ou d'une récurrence à corriger", async () => {
    await seed()
    const { world } = kit.kit
    const id = (await kit.add({ typeId: world.types.Bug })).body.id as string
    await context.prisma.project.update({
      where: { id: world.projectId },
      data: { archivedAt: new Date() },
    })
    expect((await admin('post', `/${id}/run`)).body.reason).toBe('project_archived')
    await context.prisma.project.update({
      where: { id: world.projectId },
      data: { archivedAt: null },
    })
    await context.prisma.issueType.delete({ where: { id: world.types.Bug } })
    expect((await admin('post', `/${id}/run`)).body).toMatchObject({
      reason: 'recurrence_invalid',
      problems: ['type_missing'],
    })
    expect(await kit.titles()).toEqual([])
  })
})
