import { describe, expect, it } from 'vitest'

import { dueDateFrom } from '../../../src/automation/automation-actions.service.js'
import { conditionsHold } from '../../../src/automation/automation-conditions.js'

const BUG = '00000000-0000-7000-8000-000000000001'
const TASK = '00000000-0000-7000-8000-000000000002'

const issue = {
  type: { id: BUG, name: 'Bug', icon: 'bug', color: 'red', isEpic: false, isSubtask: false },
  priority: 'high' as const,
  labels: ['Client', 'front'],
  status: { id: 's', name: 'En cours', category: 'in_progress' as const },
  assignee: null,
}

describe("conditions d'une règle d'automatisation", () => {
  it('sans condition, tout ticket passe', () => {
    expect(conditionsHold({}, issue)).toBe(true)
  })

  it.each([
    [{ typeIds: [BUG] }, true],
    [{ typeIds: [TASK] }, false],
    [{ priorities: ['high' as const, 'highest' as const] }, true],
    [{ priorities: ['low' as const] }, false],
    [{ label: 'client' }, true],
    [{ label: 'back' }, false],
    [{ categories: ['in_progress' as const] }, true],
    [{ categories: ['done' as const] }, false],
    [{ subtask: false }, true],
    [{ subtask: true }, false],
    [{ unassigned: true as const }, true],
    [{ typeIds: [BUG], priorities: ['low' as const] }, false],
  ])('%j donne %s', (conditions, expected) => {
    expect(conditionsHold(conditions, issue)).toBe(expected)
  })

  it('un ticket attribué ne remplit pas « non attribué »', () => {
    expect(
      conditionsHold(
        { unassigned: true },
        {
          ...issue,
          assignee: { id: 'u', displayName: 'A', kind: 'person', avatar: null } as never,
        },
      ),
    ).toBe(false)
  })

  it("l'échéance posée par une action se compte en jours UTC depuis maintenant", () => {
    expect(dueDateFrom(new Date('2026-12-30T23:30:00Z'), 3)).toBe('2027-01-02')
  })
})
