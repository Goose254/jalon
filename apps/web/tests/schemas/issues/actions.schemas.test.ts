import { describe, expect, it } from 'vitest'

import {
  parseBulkResult,
  parseDropped,
  parseMovePlan,
  parseRefusedPlan,
  parseSubtasksRefusal,
} from '@/schemas/issues/actions.schemas'

const PLAN = {
  target: { id: 'p', key: 'ABC', name: 'Autre' },
  types: [
    {
      from: { id: 't', name: 'Bug', isEpic: false, isSubtask: false },
      to: null,
      auto: false,
      candidates: [{ id: 'u', name: 'Défaut' }],
    },
  ],
  statuses: [],
  tickets: [{ id: 'i', key: 'X-1', title: 'T', kind: 'ticket', dropped: [], missingRequired: [] }],
  cleared: { sprint: null, fixVersion: null, epic: null, detachedChildren: 0 },
  unmapped: true,
}

describe('réponses des actions sur les tickets', () => {
  it('lit la correspondance d un déplacement, aussi quand un refus la joint', () => {
    expect(parseMovePlan(PLAN).types[0]?.to).toBeNull()
    expect(parseRefusedPlan({ reason: 'move_unmapped', plan: PLAN })?.unmapped).toBe(true)
    expect(parseRefusedPlan({ reason: 'x' })).toBeNull()
  })

  it('lit le refus des sous-tâches ouvertes, et rien d autre', () => {
    const refusal = {
      openSubtasks: 2,
      cascade: true,
      target: { id: 's', name: 'Terminé' },
      reason: 'subtasks_not_done',
    }

    expect(parseSubtasksRefusal(refusal)).toEqual({
      openSubtasks: 2,
      cascade: true,
      target: { id: 's', name: 'Terminé' },
    })
    expect(parseSubtasksRefusal({ reason: 'stale' })).toBeNull()
  })

  it('lit les valeurs abandonnées et le compte rendu d un lot', () => {
    expect(parseDropped({ dropped: [{ ticket: 'A-1', name: 'Cible', value: 'v' }] })).toHaveLength(
      1,
    )
    expect(parseDropped({})).toEqual([])
    expect(
      parseBulkResult({
        results: [{ id: 'i', key: null, title: null, status: 'skipped', reason: 'not_found' }],
        summary: { done: 0, skipped: 1, failed: 0 },
      }).results[0]?.reason,
    ).toBe('not_found')
    expect(() =>
      parseBulkResult({ results: [{ id: 'i', status: 'weird' }], summary: {} }),
    ).toThrow()
  })
})
