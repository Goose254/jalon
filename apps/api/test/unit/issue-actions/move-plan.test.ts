import { describe, expect, it } from 'vitest'

import type { CustomFieldView } from '../../../src/fields/fields.types.js'
import { planMove } from '../../../src/issue-actions/move/move-plan.js'
import type { MoveTarget } from '../../../src/issue-actions/move/move.types.js'
import type { IssueView } from '../../../src/issues/issue.types.js'

const field = (key: string, over: Partial<CustomFieldView> = {}): CustomFieldView => ({
  id: key,
  key,
  name: key.toUpperCase(),
  kind: 'text',
  required: false,
  position: 0,
  typeIds: [],
  archived: false,
  options: [],
  ...over,
})

const issue = (key: string, over: Record<string, unknown> = {}): IssueView =>
  ({
    id: key,
    key,
    title: key,
    type: { id: 't-bug', name: 'Bug', icon: 'bug', color: 'red', isEpic: false, isSubtask: false },
    status: { id: 's-review', name: 'Examiner', category: 'in_progress' },
    sprint: null,
    fixVersion: null,
    parent: null,
    custom: {},
    ...over,
  }) as unknown as IssueView

const target: MoveTarget = {
  project: { id: 'p2', key: 'XYZ', name: 'Autre' },
  types: [
    { id: 'x-story', name: 'Story', isEpic: false, isSubtask: false },
    { id: 'x-defect', name: 'Défaut', isEpic: false, isSubtask: false },
    { id: 'x-epic', name: 'Epic', isEpic: true, isSubtask: false },
    { id: 'x-sub', name: 'Sous-tâche', isEpic: false, isSubtask: true },
  ],
  statuses: [
    { id: 'x-todo', name: 'À faire', category: 'todo' },
    { id: 'x-review', name: 'examiner', category: 'in_progress' },
  ],
}

const plan = (over: Partial<Parameters<typeof planMove>[0]> = {}) =>
  planMove({
    tickets: [issue('A-1')],
    sourceFields: [],
    targetFields: [],
    target,
    typeMap: {},
    statusMap: {},
    detachedChildren: 0,
    ...over,
  })

describe('correspondance d un déplacement', () => {
  it('apparie les statuts par le nom (casse ignorée) et laisse sans correspondance un type de nom absent', () => {
    const result = plan()

    expect(result.statuses[0]).toMatchObject({ to: { id: 'x-review' }, auto: true })
    expect(result.types[0]).toMatchObject({ to: null, auto: false })
    expect(result.types[0]?.candidates.map((candidate) => candidate.name)).toEqual([
      'Story',
      'Défaut',
    ])
    expect(result.unmapped).toBe(true)
  })

  it('prend le choix de la personne parmi les candidats de la même nature, jamais ailleurs', () => {
    const chosen = plan({ typeMap: { 't-bug': 'x-defect' } })
    const wrongKind = plan({ typeMap: { 't-bug': 'x-epic' } })

    expect(chosen.types[0]).toMatchObject({ to: { id: 'x-defect' }, auto: false })
    expect(chosen.unmapped).toBe(false)
    expect(wrongKind.types[0]?.to).toBeNull()
  })

  it('apparie une sous-tâche avec un type sous-tâche, et chaque ticket du lot garde son propre type', () => {
    const result = plan({
      typeMap: { 't-bug': 'x-story' },
      tickets: [
        issue('A-1'),
        issue('A-2', {
          type: {
            id: 't-sub',
            name: 'Sous-tâche',
            icon: 'subtask',
            color: 'grey',
            isEpic: false,
            isSubtask: true,
          },
        }),
      ],
    })

    expect(result.tickets.map((ticket) => [ticket.kind, ticket.typeTo])).toEqual([
      ['ticket', 'x-story'],
      ['subtask', 'x-sub'],
    ])
    expect(result.types).toHaveLength(2)
  })

  it('reprend les champs par clé et genre, les choix par libellé, et liste ce qui est abandonné', () => {
    const source = [
      field('equipe'),
      field('cible'),
      field('niveau', {
        kind: 'select',
        options: [{ id: 'o1', label: 'Haut', position: 0, archived: false }],
      }),
      field('tags', {
        kind: 'multi_select',
        options: [
          { id: 'a', label: 'x', position: 0, archived: false },
          { id: 'b', label: 'y', position: 1, archived: false },
        ],
      }),
    ]
    const targetFields = [
      field('equipe'),
      field('niveau', {
        kind: 'select',
        options: [{ id: 'n1', label: 'haut', position: 0, archived: false }],
      }),
      field('tags', {
        kind: 'multi_select',
        options: [{ id: 't1', label: 'X', position: 0, archived: false }],
      }),
    ]
    const result = plan({
      typeMap: { 't-bug': 'x-defect' },
      sourceFields: source,
      targetFields,
      tickets: [
        issue('A-1', {
          custom: {
            equipe: 'Alpha',
            cible: 'Perdue',
            niveau: { id: 'o1', label: 'Haut' },
            tags: [
              { id: 'a', label: 'x' },
              { id: 'b', label: 'y' },
            ],
          },
        }),
      ],
    })

    expect(result.tickets[0]?.stored).toEqual({ equipe: 'Alpha', niveau: 'n1', tags: ['t1'] })
    expect(result.tickets[0]?.dropped).toEqual([
      { key: 'cible', name: 'CIBLE', value: 'Perdue' },
      { key: 'tags', name: 'TAGS', value: 'y' },
    ])
  })

  it('signale un champ obligatoire du projet de destination sans valeur, et ce qui sera vidé', () => {
    const result = plan({
      typeMap: { 't-bug': 'x-defect' },
      targetFields: [field('client', { required: true })],
      tickets: [
        issue('A-1', {
          sprint: { id: 's', name: 'S1', state: 'planned' },
          parent: { id: 'e', key: 'A-9' },
        }),
      ],
      detachedChildren: 2,
    })

    expect(result.tickets[0]?.missingRequired).toEqual(['client'])
    expect(result.cleared).toEqual({
      sprint: 'S1',
      fixVersion: null,
      epic: 'A-9',
      detachedChildren: 2,
    })
  })
})
