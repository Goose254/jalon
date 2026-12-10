import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { AutomationListener } from '../../src/automation/automation-listener.service.js'
import { AutomationSchedule } from '../../src/automation/automation-schedule.service.js'
import { AUTOMATION_RATE_PER_MINUTE } from '../../src/automation/automation.types.js'
import { decodeEvent } from '../../src/outbox/outbox-codec.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { automationKit } from '../support/automation.js'
import type { AutomationKit } from '../support/automation.js'
import { send } from '../support/people.js'
import { purgeTickets } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@automation-safety.example.test'
const KEYS = ['ARS']
const DAY_MS = 86_400_000

describe("règles d'automatisation : idempotence, boucles, plafonds et planification", () => {
  let context: AccountsContext
  let kit: AutomationKit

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
    kit = await automationKit(context, SUFFIX, 'ARS')
    await kit.drain()
  }
  const executions = (ruleId: string) =>
    context.prisma.automationExecution.findMany({ where: { ruleId } })

  it('une même ligne de l outbox remise deux fois ne fait tourner la règle qu une fois', async () => {
    await seed()
    const rule = await kit.rule({
      trigger: { type: 'issue.created' },
      actions: [{ type: 'comment', text: 'Bonjour' }],
    })
    const { id, number } = await kit.create()
    await kit.drain()
    const row = await context.prisma.domainEventOutbox.findFirstOrThrow({
      where: { projectId: kit.world.projectId, name: 'issue.created' },
    })
    const listener = context.app.get(AutomationListener)
    const meta = { id: row.id, seq: Number(row.seq), createdAt: row.createdAt }
    await listener.handle(decodeEvent(row), meta)
    await listener.handle(decodeEvent(row), meta)

    expect(await executions(rule.body.id)).toHaveLength(1)
    expect(await context.prisma.issueComment.count({ where: { issueId: id } })).toBe(1)
    expect((await kit.issue(number)).commentCount).toBe(1)
  })

  it('un changement fait par une règle n en déclenche aucune autre : deux règles miroirs tournent une fois chacune', async () => {
    await seed()
    const { statuses } = kit.world
    const reopen = await kit.rule({
      name: 'Rouvrir',
      trigger: { type: 'issue.transitioned', toStatusId: statuses['Terminé'], toCategory: null },
      actions: [{ type: 'transition', statusId: statuses['En cours'] }],
    })
    const close = await kit.rule({
      name: 'Fermer',
      trigger: { type: 'issue.transitioned', toStatusId: statuses['En cours'], toCategory: null },
      actions: [{ type: 'transition', statusId: statuses['Terminé'] }],
    })
    const { number } = await kit.create()

    expect((await kit.transition(number, 'Terminé')).status).toBe(200)
    await kit.drain()
    expect((await kit.issue(number)).status.name).toBe('En cours')
    expect(await executions(reopen.body.id)).toHaveLength(1)
    expect(await executions(close.body.id)).toHaveLength(0)

    expect((await kit.transition(number, 'Examiner')).status).toBe(200)
    expect((await kit.transition(number, 'En cours')).status).toBe(200)
    await kit.drain()
    await kit.drain()
    expect((await kit.issue(number)).status.name).toBe('Terminé')
    expect(await executions(reopen.body.id)).toHaveLength(1)
    expect(await executions(close.body.id)).toHaveLength(1)

    const moves = (await kit.history(number)).filter((change) => change.field === 'status')
    expect(moves.map((change) => [change.after.name, change.origin?.rule.name ?? null])).toEqual([
      ['Terminé', null],
      ['En cours', 'Rouvrir'],
      ['Examiner', null],
      ['En cours', null],
      ['Terminé', 'Fermer'],
    ])
  })

  it('sous-tâches terminées : le parent ne bouge qu à la fermeture de la dernière', async () => {
    await seed()
    const { world } = kit
    const rule = await kit.rule({
      name: 'Fermer le parent',
      trigger: { type: 'subtasks.done' },
      actions: [{ type: 'transition', statusId: world.statuses['Terminé'] }],
    })
    const parent = await kit.create({}, world.admin)
    const first = await kit.create({ typeId: world.types['Sous-tâche'], parentId: parent.id })
    const second = await kit.create({ typeId: world.types['Sous-tâche'], parentId: parent.id })

    await kit.transition(first.number, 'Terminé', world.lead)
    await kit.drain()
    expect((await kit.issue(parent.number)).status.name).toBe('À faire')
    expect(await executions(rule.body.id)).toHaveLength(0)

    await kit.transition(second.number, 'Terminé', world.lead)
    await kit.drain()
    expect((await kit.issue(parent.number)).status.name).toBe('Terminé')
    expect(await kit.runs(rule.body.id)).toMatchObject([
      { issueKey: (await kit.issue(parent.number)).key, outcome: 'ok' },
    ])
  })

  it('un projet archivé ou un ticket archivé ne fait tourner aucune règle', async () => {
    await seed()
    const rule = await kit.rule({
      trigger: { type: 'issue.transitioned', toStatusId: null, toCategory: null },
      actions: [{ type: 'priority', priority: 'highest' }],
    })
    const { number } = await kit.create()
    await kit.transition(number, 'En cours')
    await context.prisma.project.update({
      where: { id: kit.world.projectId },
      data: { archivedAt: new Date() },
    })
    await kit.drain()
    expect(await executions(rule.body.id)).toHaveLength(0)
    expect((await kit.issue(number)).priority).toBe('medium')
  })

  it('au-delà du débit par minute, les exécutions sont abandonnées et l abandon noté une fois', async () => {
    await seed()
    const rule = await kit.rule({
      trigger: { type: 'issue.created' },
      actions: [{ type: 'label.add', label: 'vu' }],
    })
    const minute = Math.floor(Date.now() / 60_000)
    const key = `jalon:automation:rate:${kit.world.projectId}:${String(minute)}`
    await context.valkey.client.set(key, String(AUTOMATION_RATE_PER_MINUTE), 'PX', 120_000)
    const first = await kit.create()
    const second = await kit.create()
    await kit.drain()

    expect((await kit.issue(first.number)).labels).toEqual([])
    expect((await kit.issue(second.number)).labels).toEqual([])
    expect(await kit.runs(rule.body.id)).toMatchObject([
      { outcome: 'failed', reason: 'rate_limited' },
    ])
  })

  it('ticket sans changement : une fois par occurrence, puis de nouveau après un changement', async () => {
    await seed()
    const rule = await kit.rule({
      name: 'Relancer',
      trigger: { type: 'issue.stale', days: 5 },
      conditions: { priorities: ['medium'] },
      actions: [{ type: 'comment', text: 'Toujours d actualité ?' }],
    })
    const stale = await kit.create()
    const other = await kit.create({ priority: 'low' })
    const done = await kit.create()
    await kit.transition(done.number, 'Terminé')
    await kit.drain()
    const schedule = context.app.get(AutomationSchedule)
    const later = new Date(Date.now() + 6 * DAY_MS)

    expect(await schedule.run(later)).toBe(1)
    expect(await schedule.run(later)).toBe(0)
    expect((await kit.issue(stale.number)).commentCount).toBe(1)
    expect((await kit.issue(other.number)).commentCount).toBe(0)
    expect((await kit.issue(done.number)).commentCount).toBe(0)

    const current = await kit.issue(stale.number)
    await send(context, kit.world.admin, 'patch', `${kit.world.base}/issues/${stale.number}`, {
      version: current.version,
      title: 'Toujours là',
    })
    expect(await schedule.run(new Date(Date.now() + 2 * DAY_MS))).toBe(0)
    expect(await schedule.run(later)).toBe(1)
    expect(await executions(rule.body.id)).toHaveLength(2)
  })

  it('échéance : avant (dans N jours ou moins) et après (dépassée de N jours), une fois par échéance', async () => {
    await seed()
    const today = new Date()
    const day = (offset: number): string =>
      new Date(today.getTime() + offset * DAY_MS).toISOString().slice(0, 10)
    const before = await kit.rule({
      name: 'Prévenir',
      trigger: { type: 'issue.due', when: 'before', days: 2 },
      actions: [{ type: 'notify', to: 'lead', userId: null }],
    })
    const after = await kit.rule({
      name: 'En retard',
      trigger: { type: 'issue.due', when: 'after', days: 1 },
      actions: [{ type: 'label.add', label: 'retard' }],
    })
    const soon = await kit.create({ dueDate: day(2) })
    const far = await kit.create({ dueDate: day(5) })
    const late = await kit.create({ dueDate: day(-3) })
    await kit.drain()
    const schedule = context.app.get(AutomationSchedule)

    expect(await schedule.run(today)).toBe(2)
    expect(await schedule.run(today)).toBe(0)
    expect((await executions(before.body.id)).map((row) => row.issueId)).toEqual([soon.id])
    expect((await executions(after.body.id)).map((row) => row.issueId)).toEqual([late.id])
    expect((await kit.issue(late.number)).labels).toEqual(['retard'])
    expect(
      await context.prisma.notification.count({ where: { issueId: soon.id, kind: 'automation' } }),
    ).toBe(1)
    // Trois jours plus tard : l'échéance lointaine approche, la proche est dépassée d'un jour.
    expect(await schedule.run(new Date(today.getTime() + 3 * DAY_MS))).toBe(2)
    expect((await executions(before.body.id)).map((row) => row.issueId)).toContain(far.id)
    expect((await executions(after.body.id)).map((row) => row.issueId)).toContain(soon.id)
  })

  it('la purge garde trente jours et deux cents exécutions par règle, sans toucher aux repères', async () => {
    await seed()
    const rule = await kit.rule({
      trigger: { type: 'issue.stale', days: 1 },
      actions: [{ type: 'priority', priority: 'low' }],
    })
    const { id } = await kit.create()
    await context.prisma.automationMarker.create({
      data: { ruleId: rule.body.id, issueId: id, occurrence: 'stale:1' },
    })
    const now = Date.now()
    await context.prisma.automationExecution.createMany({
      data: Array.from({ length: 210 }, (_, index) => ({
        ruleId: rule.body.id,
        issueId: id,
        issueKey: 'ARS-1',
        occurrence: `old:${String(index)}`,
        outcome: 'ok',
        createdAt: new Date(now - (index < 5 ? 40 : 1) * DAY_MS - index * 1000),
      })),
    })
    expect(await context.app.get(AutomationSchedule).prune(new Date(now))).toBe(10)
    expect(await executions(rule.body.id)).toHaveLength(200)
    expect(await context.prisma.automationMarker.count({ where: { ruleId: rule.body.id } })).toBe(1)
    expect(await kit.runs(rule.body.id)).toHaveLength(50)
  })
})
