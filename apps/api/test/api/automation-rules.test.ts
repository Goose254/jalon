import { AUTOMATION_RULES_MAX } from '@jalon/shared'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { automationKit } from '../support/automation.js'
import type { AutomationKit } from '../support/automation.js'
import { send } from '../support/people.js'
import { purgeTickets, seedTicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@automation-rules.example.test'
const KEYS = ['ARA', 'ARB']
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe("règles d'automatisation : écriture", () => {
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
    kit = await automationKit(context, SUFFIX, 'ARA')
  }
  const audit = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({
      where: { action, data: { path: ['projectId'], equals: kit.world.projectId } },
    })
  const onDone = (): Record<string, unknown> => ({
    type: 'issue.transitioned',
    toStatusId: kit.world.statuses['Terminé'],
    toCategory: null,
  })

  it('crée, lit, modifie, active, ordonne et supprime une règle, avec un événement d audit par écriture', async () => {
    await seed()
    const { world } = kit
    const created = await kit.rule({
      name: '  Livrer  ',
      trigger: onDone(),
      conditions: { priorities: ['high'] },
      actions: [
        { type: 'assign', to: 'nobody', userId: null },
        { type: 'label.add', label: 'livré' },
      ],
    })
    expect(created.body).toEqual({
      id: expect.any(String),
      name: 'Livrer',
      enabled: true,
      position: 0,
      trigger: onDone(),
      conditions: { priorities: ['high'] },
      actions: [
        { type: 'assign', to: 'nobody', userId: null },
        { type: 'label.add', label: 'livré' },
      ],
      problems: [],
      lastRun: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
    const second = await kit.rule({
      name: 'Accueillir',
      trigger: { type: 'issue.created' },
      actions: [{ type: 'assign', to: 'lead', userId: null }],
    })
    const id = created.body.id as string

    expect((await send(context, world.admin, 'get', kit.path(`/${id}`))).body).toEqual(created.body)
    const patched = await send(context, world.admin, 'patch', kit.path(`/${id}`), {
      name: 'Livrer vite',
      actions: [{ type: 'priority', priority: 'highest' }],
    })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({
      name: 'Livrer vite',
      trigger: onDone(),
      actions: [{ type: 'priority', priority: 'highest' }],
    })

    const off = await send(context, world.admin, 'put', kit.path(`/${id}/enabled`), {
      enabled: false,
    })
    expect(off.body.enabled).toBe(false)
    await send(context, world.admin, 'put', kit.path(`/${id}/enabled`), { enabled: true })

    const ordered = await send(context, world.admin, 'put', kit.path('/order'), {
      ids: [second.body.id, id],
    })
    expect(ordered.body.rules.map((rule: { name: string }) => rule.name)).toEqual([
      'Accueillir',
      'Livrer vite',
    ])
    expect(
      (await send(context, world.admin, 'put', kit.path('/order'), { ids: [id] })).status,
    ).toBe(400)

    expect((await send(context, world.admin, 'delete', kit.path(`/${id}`))).status).toBe(204)
    expect((await send(context, world.admin, 'get', kit.path(`/${id}`))).status).toBe(404)
    expect((await send(context, world.admin, 'delete', kit.path(`/${UNKNOWN}`))).status).toBe(404)
    expect((await send(context, world.admin, 'get', kit.path())).body.rules).toHaveLength(1)

    expect(await audit('automation.create')).toBe(2)
    expect(await audit('automation.update')).toBe(2)
    expect(await audit('automation.disable')).toBe(1)
    expect(await audit('automation.enable')).toBe(1)
    expect(await audit('automation.delete')).toBe(1)
  })

  it('refuse un corps hors du catalogue : déclencheur inconnu, quatre actions, cible sans membre', async () => {
    await seed()
    const bodies = [
      { trigger: { type: 'issue.archived' }, actions: [{ type: 'priority', priority: 'low' }] },
      {
        trigger: { type: 'issue.created' },
        actions: Array.from({ length: 4 }, () => ({ type: 'priority', priority: 'low' })),
      },
      { trigger: { type: 'issue.created' }, actions: [] },
      {
        trigger: { type: 'issue.created' },
        actions: [{ type: 'assign', to: 'user', userId: null }],
      },
      {
        trigger: { type: 'issue.created' },
        actions: [{ type: 'notify', to: 'lead', userId: kit.world.member.id }],
      },
      { trigger: { type: 'issue.stale', days: 0 }, actions: [{ type: 'due', days: 1 }] },
      {
        trigger: { type: 'issue.created' },
        actions: [{ type: 'comment', text: 'x'.repeat(1001) }],
      },
      {
        trigger: { type: 'issue.created' },
        actions: [{ type: 'eval', code: 'alert(1)' }],
      },
    ]
    for (const body of bodies) {
      await kit.rule(body, 400)
    }
  })

  it("refuse à l'écriture un statut, un type ou un membre qui n'appartient pas au projet", async () => {
    await seed()
    const other = await seedTicketWorld(context, `-b${SUFFIX}`, 'ARB')
    const cases: [Record<string, unknown>, string][] = [
      [
        {
          trigger: {
            type: 'issue.transitioned',
            toStatusId: other.statuses['Terminé'],
            toCategory: null,
          },
          actions: [{ type: 'priority', priority: 'low' }],
        },
        'status_missing',
      ],
      [
        {
          trigger: { type: 'issue.created' },
          actions: [{ type: 'transition', statusId: other.statuses['En cours'] }],
        },
        'status_missing',
      ],
      [
        {
          trigger: { type: 'issue.created' },
          conditions: { typeIds: [other.types['Bug']] },
          actions: [{ type: 'priority', priority: 'low' }],
        },
        'type_missing',
      ],
      [
        {
          trigger: { type: 'issue.created' },
          actions: [{ type: 'assign', to: 'user', userId: kit.world.outsider.id }],
        },
        'member_unavailable',
      ],
      [
        {
          trigger: { type: 'issue.created' },
          actions: [{ type: 'notify', to: 'user', userId: other.member.id }],
        },
        'member_unavailable',
      ],
    ]
    for (const [body, problem] of cases) {
      const refused = await kit.rule(body, 409)
      expect(refused.body).toMatchObject({ reason: 'automation_invalid', problems: [problem] })
    }
    const kept = await kit.rule({
      trigger: { type: 'issue.created' },
      actions: [{ type: 'priority', priority: 'low' }],
    })
    const patched = await send(context, kit.world.admin, 'patch', kit.path(`/${kept.body.id}`), {
      actions: [{ type: 'transition', statusId: other.statuses['Terminé'] }],
    })
    expect(patched.status).toBe(409)
  })

  it(`plafonne le projet à ${AUTOMATION_RULES_MAX} règles`, async () => {
    await seed()
    await context.prisma.automationRule.createMany({
      data: Array.from({ length: AUTOMATION_RULES_MAX }, (_, index) => ({
        projectId: kit.world.projectId,
        name: `Règle ${index}`,
        position: index,
        triggerType: 'issue.created',
        trigger: { type: 'issue.created' },
        conditions: {},
        actions: [{ type: 'priority', priority: 'low' }],
      })),
    })
    const refused = await kit.rule(
      { trigger: { type: 'issue.created' }, actions: [{ type: 'priority', priority: 'low' }] },
      409,
    )
    expect(refused.body.reason).toBe('automation_limit')
  })

  it('montre « à corriger » une règle dont le membre a quitté le projet ou dont le statut a disparu', async () => {
    await seed()
    const { world } = kit
    const assign = await kit.rule({
      name: 'Confier',
      trigger: { type: 'issue.created' },
      actions: [{ type: 'assign', to: 'user', userId: world.otherMember.id }],
    })
    const move = await kit.rule({
      name: 'Examiner',
      trigger: { type: 'issue.created' },
      actions: [{ type: 'transition', statusId: world.statuses['Examiner'] }],
    })
    await kit.removeMember(world.otherMember)
    expect(
      (
        await send(
          context,
          world.admin,
          'delete',
          `${world.base}/workflow/statuses/${world.statuses['Examiner']}`,
        )
      ).status,
    ).toBe(204)

    const rules = (await send(context, world.admin, 'get', kit.path())).body.rules as {
      id: string
      problems: string[]
    }[]
    expect(rules.find((rule) => rule.id === assign.body.id)?.problems).toEqual([
      'member_unavailable',
    ])
    expect(rules.find((rule) => rule.id === move.body.id)?.problems).toEqual(['status_missing'])
  })
})
