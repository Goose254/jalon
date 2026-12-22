import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { automationKit } from '../support/automation.js'
import type { AutomationKit } from '../support/automation.js'
import { send } from '../support/people.js'
import { purgeTickets } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@automation-runs.example.test'
const KEYS = ['ARR']
const BACKLOG_TIMEOUT_MS = 120_000

describe("règles d'automatisation : déclencheurs, conditions et actions", () => {
  let context: AccountsContext
  let kit: AutomationKit

  beforeAll(async () => {
    context = await createAccountsApp()
    // Les événements laissés par les suites précédentes passent ici, hors du délai d'un test.
    const outbox = context.app.get(OutboxDispatcher)
    while ((await outbox.drain(1_000)) > 0);
  }, BACKLOG_TIMEOUT_MS)

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    kit = await automationKit(context, SUFFIX, 'ARR')
    await kit.drain()
  }
  const priority = (value: string) => [{ type: 'priority', priority: value }]

  it('à la création : chaque action passe par les écritures ordinaires, sans auteur, au nom de la règle', async () => {
    await seed()
    const { world } = kit
    const rule = await kit.rule({
      name: 'Trier',
      trigger: { type: 'issue.created' },
      actions: [
        { type: 'assign', to: 'lead', userId: null },
        { type: 'label.add', label: 'trié' },
        { type: 'comment', text: 'Pris en charge.\nMerci.' },
      ],
    })
    const second = await kit.rule({
      name: 'Dater',
      trigger: { type: 'issue.created' },
      actions: [
        { type: 'priority', priority: 'high' },
        { type: 'due', days: 3 },
        { type: 'notify', to: 'lead', userId: null },
      ],
    })
    const { number, id } = await kit.create()
    await kit.drain()

    const issue = await kit.issue(number)
    const due = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
    expect(issue).toMatchObject({
      assignee: { id: world.admin.id },
      labels: ['trié'],
      priority: 'high',
      dueDate: due,
    })
    const origin = (ruleId: string, name: string) => ({ kind: 'rule', rule: { id: ruleId, name } })
    const changes = (await kit.history(number)).filter((change) => change.field !== 'created')
    expect(changes.map((change) => [change.field, change.actor, change.origin])).toEqual([
      ['assignee', null, origin(rule.body.id, 'Trier')],
      ['labels', null, origin(rule.body.id, 'Trier')],
      ['priority', null, origin(second.body.id, 'Dater')],
      ['dueDate', null, origin(second.body.id, 'Dater')],
    ])
    const comments = (
      await send(context, world.admin, 'get', `${world.base}/issues/${number}/comments`)
    ).body.comments
    expect(comments).toMatchObject([{ author: null, origin: origin(rule.body.id, 'Trier') }])
    expect(JSON.stringify(comments[0].body)).toContain('Pris en charge.')

    const notifications = await context.prisma.notification.findMany({
      where: { issueId: id, kind: 'automation' },
    })
    expect(notifications).toMatchObject([
      {
        recipientId: world.admin.id,
        actorId: null,
        source: { system: 'automation', rule: { id: second.body.id, name: 'Dater' } },
      },
    ])

    const rows = await context.prisma.domainEventOutbox.findMany({
      where: { projectId: world.projectId, originRuleId: { not: null } },
      orderBy: { seq: 'asc' },
    })
    expect(rows.map((row) => row.name)).toEqual([
      'issue.updated',
      'issue.updated',
      'issue.commented',
      'issue.updated',
      'issue.updated',
    ])
    for (const row of rows) {
      expect(row.actorId).toBeNull()
      expect(Object.keys(row.payload as object)).not.toContain('origin')
    }
    expect((await kit.runs(rule.body.id)).map((run) => [run.issueKey, run.outcome])).toEqual([
      [issue.key, 'ok'],
    ])
  })

  it('au passage : seulement vers le statut ou la catégorie attendus', async () => {
    await seed()
    await kit.rule({
      name: 'Vers terminé',
      trigger: {
        type: 'issue.transitioned',
        toStatusId: kit.world.statuses['Terminé'],
        toCategory: null,
      },
      actions: priority('highest'),
    })
    await kit.rule({
      name: 'En cours',
      trigger: { type: 'issue.transitioned', toStatusId: null, toCategory: 'in_progress' },
      actions: [{ type: 'label.add', label: 'commencé' }],
    })
    const { number } = await kit.create()
    await kit.transition(number, 'Examiner')
    await kit.drain()
    expect(await kit.issue(number)).toMatchObject({ priority: 'medium', labels: ['commencé'] })

    await kit.transition(number, 'Terminé')
    await kit.drain()
    expect((await kit.issue(number)).priority).toBe('highest')
  })

  it("à l'attribution : un changement de responsable, y compris vers personne, et rien d'autre", async () => {
    await seed()
    const { world } = kit
    const rule = await kit.rule({
      name: 'Attribué',
      trigger: { type: 'issue.assigned' },
      actions: [{ type: 'label.add', label: 'vu' }],
    })
    const { number } = await kit.create()
    const patch = async (body: Record<string, unknown>): Promise<void> => {
      const current = await kit.issue(number)
      const response = await send(context, world.admin, 'patch', `${world.base}/issues/${number}`, {
        version: current.version,
        ...body,
      })
      expect(response.status).toBe(200)
      await kit.drain()
    }
    await patch({ priority: 'low' })
    expect(await kit.runs(rule.body.id)).toHaveLength(0)
    await patch({ assigneeId: world.member.id })
    expect(await kit.runs(rule.body.id)).toHaveLength(1)
    await patch({ assigneeId: null })
    expect(await kit.runs(rule.body.id)).toHaveLength(2)
  })

  it('les conditions filtrent sans laisser de trace au journal', async () => {
    await seed()
    const { world } = kit
    const cases: [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>][] = [
      [{ typeIds: [world.types['Bug']] }, { typeId: world.types['Bug'] }, {}],
      [{ priorities: ['high', 'highest'] }, { priority: 'high' }, { priority: 'low' }],
      [{ label: 'Client' }, { labels: ['client'] }, { labels: ['interne'] }],
      [{ categories: ['todo'] }, {}, {}],
      [{ unassigned: true }, {}, { assigneeId: world.member.id }],
    ]
    for (const [index, [conditions, matching, other]] of cases.entries()) {
      const rule = await kit.rule({
        name: `Condition ${String(index)}`,
        trigger: { type: 'issue.created' },
        conditions,
        actions: [{ type: 'label.add', label: `c${String(index)}` }],
      })
      const yes = await kit.create(matching, world.admin)
      const no = await kit.create(other, world.admin)
      await kit.drain()
      expect((await kit.issue(yes.number)).labels).toContain(`c${String(index)}`)
      const expectedOther = index === 3
      expect((await kit.issue(no.number)).labels.includes(`c${String(index)}`)).toBe(expectedOther)
      expect(await kit.runs(rule.body.id)).toHaveLength(expectedOther ? 2 : 1)
      await send(context, world.admin, 'delete', kit.path(`/${rule.body.id}`))
    }

    const subtaskRule = await kit.rule({
      name: 'Sous-tâches',
      trigger: { type: 'issue.created' },
      conditions: { subtask: true },
      actions: [{ type: 'label.add', label: 'sous' }],
    })
    const parent = await kit.create({}, world.admin)
    const child = await kit.create(
      { typeId: world.types['Sous-tâche'], parentId: parent.id },
      world.admin,
    )
    await kit.drain()
    expect((await kit.issue(child.number)).labels).toEqual(['sous'])
    expect((await kit.issue(parent.number)).labels).toEqual([])
    expect(await kit.runs(subtaskRule.body.id)).toHaveLength(1)
  })

  it('une action en échec arrête les suivantes ; un membre retiré après coup fait échouer proprement', async () => {
    await seed()
    const { world } = kit
    const rule = await kit.rule({
      name: 'Confier',
      trigger: { type: 'issue.created' },
      actions: [
        { type: 'label.add', label: 'avant' },
        { type: 'assign', to: 'user', userId: world.otherMember.id },
        { type: 'priority', priority: 'highest' },
      ],
    })
    await kit.removeMember(world.otherMember)
    const { number } = await kit.create()
    await kit.drain()

    expect(await kit.issue(number)).toMatchObject({
      labels: ['avant'],
      assignee: null,
      priority: 'medium',
    })
    expect(await kit.runs(rule.body.id)).toMatchObject([
      { outcome: 'failed', reason: 'member_unavailable' },
    ])
    const listed = (await send(context, world.admin, 'get', kit.path())).body.rules[0]
    expect(listed).toMatchObject({
      problems: ['member_unavailable'],
      lastRun: { outcome: 'failed', reason: 'member_unavailable' },
    })
  })

  it('une transition vers un statut supprimé ou sans passage échoue avec son motif', async () => {
    await seed()
    const { world } = kit
    const gone = await kit.rule({
      name: 'Examiner',
      trigger: { type: 'issue.created' },
      actions: [{ type: 'transition', statusId: world.statuses['Examiner'] }],
    })
    await send(
      context,
      world.admin,
      'delete',
      `${world.base}/workflow/statuses/${world.statuses['Examiner']}`,
    )
    const { number } = await kit.create()
    await kit.drain()
    expect((await kit.issue(number)).status.name).toBe('À faire')
    expect(await kit.runs(gone.body.id)).toMatchObject([
      { outcome: 'failed', reason: 'status_missing' },
    ])
  })
})
