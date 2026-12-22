import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { RecurrenceRunRepo } from '../../src/recurrences/recurrence-run.repo.js'
import { SettingsService } from '../../src/settings/settings.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { DAILY, recurrenceKit } from '../support/recurrences.js'
import type { RecurrenceKit } from '../support/recurrences.js'
import { purgeTickets } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@recurrence-runs.example.test'
const KEYS = ['RCR']
/** L'occurrence échue des tests, et un tour du planificateur juste après. */
const DUE = '2026-03-02T09:00:00.000Z'
const NOW = '2026-03-02T09:00:30.000Z'
const BACKLOG_TIMEOUT_MS = 120_000
const NEXT = new Date('2026-03-03T09:00:00.000Z')

describe('tickets récurrents : passages', () => {
  let context: AccountsContext
  let kit: RecurrenceKit

  beforeAll(async () => {
    context = await createAccountsApp()
    // Les événements laissés par toutes les suites précédentes passent ici, hors du délai d'un test.
    const outbox = context.app.get(OutboxDispatcher)
    while ((await outbox.drain(1_000)) > 0);
  }, BACKLOG_TIMEOUT_MS)

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await purgeTickets(context, SUFFIX, KEYS)
    await context.prisma.instanceSetting.deleteMany({ where: { key: 'instance.language' } })
    await flushTestValkey(context.valkey.client)
    await context.app.get(SettingsService).invalidate()
  })

  const seed = async (): Promise<void> => {
    kit = await recurrenceKit(context, SUFFIX, 'RCR')
    await kit.kit.drain()
  }

  it('crée le ticket par la voie ordinaire, sans auteur, au nom de la récurrence', async () => {
    await seed()
    const { world, history, issue, drain } = kit.kit
    const id = await kit.dueAt(DUE, {
      title: 'Sauvegarde du {date}, semaine {semaine} de {mois} {annee}',
      typeId: world.types.Bug,
      priority: 'high',
      labels: ['ops'],
      assignee: { to: 'user', userId: world.member.id },
      dueDays: 5,
      description: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Lire le journal.' }] }],
      },
    })
    expect(await kit.run(NOW)).toBe(1)
    expect(await kit.run(NOW)).toBe(0)

    const ticket = await issue(1)
    expect(ticket).toMatchObject({
      key: 'RCR-1',
      title: 'Sauvegarde du 02/03/2026, semaine 10 de mars 2026',
      type: { id: world.types.Bug },
      status: { id: world.statuses['À faire'] },
      priority: 'high',
      labels: ['ops'],
      reporter: null,
      assignee: { id: world.member.id },
      dueDate: '2026-03-07',
    })
    expect(JSON.stringify(ticket['description'])).toContain('Lire le journal.')
    const origin = { kind: 'recurrence', recurrence: { id, name: 'Sauvegarde' } }
    expect(await history(1)).toMatchObject([{ field: 'created', actor: null, origin }])

    const notifications = await context.prisma.notification.findMany({
      where: { issueId: ticket['id'] },
    })
    expect(notifications).toMatchObject([
      {
        recipientId: world.member.id,
        kind: 'assigned',
        actorId: null,
        source: { system: 'recurrence', recurrence: origin.recurrence },
      },
    ])
    const listed = await send(context, world.member, 'get', '/api/notifications')
    expect(listed.body.notifications).toMatchObject([
      { actor: null, source: { system: 'recurrence', recurrence: origin.recurrence } },
    ])

    const events = await context.prisma.domainEventOutbox.findMany({
      where: { projectId: world.projectId },
    })
    expect(events).toMatchObject([{ name: 'issue.created', actorId: null, originRuleId: null }])
    await drain()

    expect(await kit.row(id)).toMatchObject({
      nextRunAt: NEXT,
      occurrences: 1,
      failures: 0,
      lastIssueId: ticket['id'],
    })
    expect(await kit.runs(id)).toMatchObject([
      { occurrence: DUE, at: NOW, outcome: 'created', reason: null, issue: { key: 'RCR-1' } },
    ])
  })

  it("écrit le titre dans la langue de l'instance, à la date locale de la récurrence", async () => {
    await seed()
    await context.prisma.instanceSetting.create({ data: { key: 'instance.language', value: 'en' } })
    await context.app.get(SettingsService).invalidate()
    await kit.dueAt('2026-02-28T19:00:00.000Z', {
      title: 'Report {month}',
      schedule: { ...DAILY, timeZone: 'Asia/Kolkata', hour: 0 },
    })
    await kit.run('2026-02-28T19:00:10.000Z')

    expect(await kit.titles()).toEqual(['Report March'])
  })

  it("une règle d'automatisation sur la création répond au ticket d'une récurrence", async () => {
    await seed()
    const rule = await kit.kit.rule({
      name: 'Trier',
      trigger: { type: 'issue.created' },
      actions: [{ type: 'label.add', label: 'trié' }],
    })
    await kit.dueAt(DUE)
    await kit.run(NOW)
    await kit.kit.drain()

    expect((await kit.kit.issue(1))['labels']).toEqual(['trié'])
    expect(await kit.kit.runs(rule.body.id as string)).toMatchObject([
      { issueKey: 'RCR-1', outcome: 'ok' },
    ])
    expect(await kit.run(NOW)).toBe(0)
    expect(await kit.titles()).toHaveLength(1)
  })

  it('deux passages simultanés ne créent qu un ticket', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    const created = await Promise.all([kit.run(NOW), kit.run(NOW), kit.run(NOW)])

    expect(created.reduce((sum, count) => sum + count, 0)).toBe(1)
    expect(await kit.titles()).toHaveLength(1)
    expect(await kit.runs(id)).toHaveLength(1)
    expect((await kit.row(id)).occurrences).toBe(1)
  })

  it('un arrêt entre le ticket et son journal ne laisse ni ticket orphelin ni doublon', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    vi.spyOn(context.app.get(RecurrenceRunRepo), 'created').mockReturnValueOnce(() =>
      Promise.reject(new Error('arrêt')),
    )
    expect(await kit.run(NOW)).toBe(0)
    expect(await kit.titles()).toEqual([])
    expect((await kit.row(id)).nextRunAt).toEqual(new Date(DUE))
    expect(
      await context.prisma.domainEventOutbox.count({
        where: { projectId: kit.kit.world.projectId },
      }),
    ).toBe(0)

    expect(await kit.run(NOW)).toBe(1)
    expect(await kit.titles()).toHaveLength(1)
  })

  it('une occurrence déjà au journal ne crée pas de second ticket, et le calendrier avance', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    await kit.run(NOW)
    await context.prisma.ticketRecurrence.update({
      where: { id },
      data: { nextRunAt: new Date(DUE) },
    })
    expect(await kit.run(NOW)).toBe(0)
    expect(await kit.titles()).toHaveLength(1)
    expect((await kit.row(id)).nextRunAt).toEqual(NEXT)
  })

  it('une erreur qui dure est notée en échec au bout d une heure', async () => {
    await seed()
    const id = await kit.dueAt(DUE)
    vi.spyOn(context.app.get(RecurrenceRunRepo), 'created').mockReturnValue(() =>
      Promise.reject(new Error('panne')),
    )
    await kit.run('2026-03-02T10:00:00.000Z')
    expect(await kit.runs(id)).toEqual([])
    await kit.run('2026-03-02T10:00:01.000Z')
    expect(await kit.runs(id)).toMatchObject([{ outcome: 'failed', reason: 'error' }])
    expect(await kit.titles()).toEqual([])
  })

  it('après un arrêt de dix occurrences, une seule crée un ticket et les autres sont manquées', async () => {
    await seed()
    const id = await kit.dueAt('2026-03-02T09:00:00.000Z', { title: 'Du {date}' })
    expect(await kit.run('2026-03-11T20:00:00.000Z')).toBe(1)

    expect(await kit.titles()).toEqual(['Du 11/03/2026'])
    const runs = await kit.runs(id)
    expect(runs.map((run) => run.outcome)).toEqual(['created', ...Array(9).fill('missed')])
    expect(runs[0]).toMatchObject({ occurrence: '2026-03-11T09:00:00.000Z' })
    expect(runs[9]).toMatchObject({ occurrence: '2026-03-02T09:00:00.000Z', issue: null })
    expect(await kit.row(id)).toMatchObject({
      nextRunAt: new Date('2026-03-12T09:00:00.000Z'),
      occurrences: 10,
    })
  })

  it('le calendrier se termine après son nombre d occurrences', async () => {
    await seed()
    const id = await kit.dueAt(DUE, {
      schedule: { ...DAILY, end: { kind: 'count', count: 2 } },
      title: 'Du {date}',
    })
    await kit.run(NOW)
    expect((await kit.row(id)).nextRunAt).toEqual(NEXT)
    await kit.run('2026-03-20T09:00:00.000Z')
    expect(await kit.row(id)).toMatchObject({ nextRunAt: null, enabled: true, occurrences: 2 })
    expect(await kit.titles()).toEqual(['Du 02/03/2026', 'Du 03/03/2026'])
    expect(await kit.run('2026-04-20T09:00:00.000Z')).toBe(0)
  })
})
