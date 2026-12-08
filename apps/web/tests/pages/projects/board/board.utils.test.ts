import { describe, expect, it } from 'vitest'

import { buildLanes, cellId, statusOfCell } from '@/pages/projects/board/board.utils'
import { card, column } from '@tests/utils/planningFixtures'

const LABELS = { noEpic: 'Sans epic', unassigned: 'Non assigné' }
const epic = { id: 'e1', key: 'ALP-1', number: 1, title: 'Portail', epicColor: null }
const ada = { id: 'u1', displayName: 'Ada' }

describe('cellId', () => {
  it('compose et relit la cellule', () => {
    expect(statusOfCell(cellId('lane', 'doing'))).toBe('doing')
    expect(statusOfCell('card-1')).toBeNull()
  })
})

describe('buildLanes', () => {
  const columns = [
    column('todo', [card('a', 'todo', { parent: epic }), card('b', 'todo', { assignee: ada })]),
    column('doing', [card('c', 'doing', { parent: epic, assignee: ada })]),
  ]

  it('sans regroupement, une seule ligne porte toutes les cartes de chaque colonne', () => {
    const lanes = buildLanes(columns, 'none', LABELS)

    expect(lanes).toHaveLength(1)
    expect(lanes[0]!.count).toBe(3)
    expect(lanes[0]!.cards['todo']!.map((i) => i.id)).toEqual(['a', 'b'])
  })

  it('regroupe par epic, la ligne sans epic en dernier', () => {
    const lanes = buildLanes(columns, 'epic', LABELS)

    expect(lanes.map((lane) => lane.label)).toEqual(['ALP-1 Portail', 'Sans epic'])
    expect(lanes[0]!.cards['doing']!.map((i) => i.id)).toEqual(['c'])
    expect(lanes[1]!.cards['doing']).toEqual([])
  })

  it('regroupe par responsable, la ligne non assigné en dernier', () => {
    const lanes = buildLanes(columns, 'assignee', LABELS)

    expect(lanes.map((lane) => lane.label)).toEqual(['Ada', 'Non assigné'])
    expect(lanes.map((lane) => lane.count)).toEqual([2, 1])
  })
})
