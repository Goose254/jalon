import { describe, expect, it } from 'vitest'

import {
  AUTOMATION_ACTIONS_MAX,
  AUTOMATION_COMMENT_MAX,
  AUTOMATION_RULE_NAME_MAX,
  automationRuleRefs,
  automationRuleSchema,
} from '../src/automation.js'

const STATUS = '00000000-0000-7000-8000-000000000001'
const TYPE = '00000000-0000-7000-8000-000000000002'
const USER = '00000000-0000-7000-8000-000000000003'

const rule = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Règle',
  trigger: { type: 'issue.created' },
  conditions: {},
  actions: [{ type: 'priority', priority: 'high' }],
  ...over,
})

const valid = (value: unknown): boolean => automationRuleSchema.safeParse(value).success

describe("catalogue des règles d'automatisation", () => {
  it('accepte chaque déclencheur, chaque condition et chaque action du catalogue', () => {
    const triggers = [
      { type: 'issue.created' },
      { type: 'issue.transitioned', toStatusId: STATUS, toCategory: null },
      { type: 'issue.transitioned', toStatusId: null, toCategory: 'done' },
      { type: 'issue.assigned' },
      { type: 'subtasks.done' },
      { type: 'issue.stale', days: 1 },
      { type: 'issue.stale', days: 365 },
      { type: 'issue.due', when: 'before', days: 0 },
      { type: 'issue.due', when: 'after', days: 30 },
    ]
    for (const trigger of triggers) {
      expect(valid(rule({ trigger })), JSON.stringify(trigger)).toBe(true)
    }
    const conditions = {
      typeIds: [TYPE],
      priorities: ['low', 'high'],
      label: 'client',
      categories: ['todo'],
      subtask: false,
      unassigned: true,
    }
    expect(valid(rule({ conditions }))).toBe(true)
    const actions = [
      { type: 'assign', to: 'user', userId: USER },
      { type: 'assign', to: 'nobody', userId: null },
      { type: 'transition', statusId: STATUS },
      { type: 'priority', priority: 'lowest' },
      { type: 'label.add', label: 'livré' },
      { type: 'label.remove', label: 'livré' },
      { type: 'due', days: 0 },
      { type: 'comment', text: 'Bonjour' },
      { type: 'notify', to: 'reporter', userId: null },
    ]
    for (const action of actions) {
      expect(valid(rule({ actions: [action] })), JSON.stringify(action)).toBe(true)
    }
  })

  it('refuse ce qui sort du catalogue ou de ses bornes', () => {
    const refused = [
      rule({ name: '' }),
      rule({ name: 'x'.repeat(AUTOMATION_RULE_NAME_MAX + 1) }),
      rule({ trigger: { type: 'issue.deleted' } }),
      rule({ trigger: { type: 'issue.stale', days: 0 } }),
      rule({ trigger: { type: 'issue.stale', days: 366 } }),
      rule({ trigger: { type: 'issue.due', when: 'before', days: 31 } }),
      rule({ trigger: { type: 'issue.created', extra: true } }),
      rule({ conditions: { typeIds: [] } }),
      rule({ conditions: { unassigned: false } }),
      rule({ conditions: { script: 'x' } }),
      rule({ actions: [] }),
      rule({
        actions: Array.from({ length: AUTOMATION_ACTIONS_MAX + 1 }, () => ({
          type: 'priority',
          priority: 'low',
        })),
      }),
      rule({ actions: [{ type: 'assign', to: 'user', userId: null }] }),
      rule({ actions: [{ type: 'assign', to: 'lead', userId: USER }] }),
      rule({ actions: [{ type: 'notify', to: 'user', userId: null }] }),
      rule({ actions: [{ type: 'comment', text: ' ' }] }),
      rule({ actions: [{ type: 'comment', text: 'x'.repeat(AUTOMATION_COMMENT_MAX + 1) }] }),
      rule({ actions: [{ type: 'due', days: -1 }] }),
      rule({ actions: [{ type: 'webhook', url: 'https://example.test' }] }),
    ]
    for (const value of refused) {
      expect(valid(value), JSON.stringify(value)).toBe(false)
    }
  })

  it('liste les statuts, types et membres que la règle désigne', () => {
    const parsed = automationRuleSchema.parse(
      rule({
        trigger: { type: 'issue.transitioned', toStatusId: STATUS, toCategory: null },
        conditions: { typeIds: [TYPE, TYPE] },
        actions: [
          { type: 'transition', statusId: STATUS },
          { type: 'assign', to: 'user', userId: USER },
          { type: 'notify', to: 'lead', userId: null },
        ],
      }),
    )

    expect(automationRuleRefs(parsed)).toEqual({
      statusIds: [STATUS],
      typeIds: [TYPE],
      userIds: [USER],
    })
  })
})
