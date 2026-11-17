import { describe, expect, it } from 'vitest'

import {
  groupDropId,
  keyOfGroupDrop,
  moveTargets,
  rankMove,
} from '@/pages/projects/backlog/backlog.utils'
import { card, group } from '@tests/utils/planningFixtures'

describe('rankMove', () => {
  const ids = ['a', 'b', 'c']

  it("monte et descend d'un cran", () => {
    expect(rankMove(ids, 'b', 'up', false)).toEqual({ index: 0, placement: { before: 'a' } })
    expect(rankMove(ids, 'b', 'down', false)).toEqual({ index: 2, placement: { after: 'c' } })
  })

  it('va en haut ou en bas', () => {
    expect(rankMove(ids, 'c', 'top', false)).toEqual({ index: 0, placement: { at: 'top' } })
    expect(rankMove(ids, 'a', 'bottom', false)).toEqual({ index: 2, placement: { at: 'bottom' } })
  })

  it('ne fait rien aux extrémités', () => {
    expect(rankMove(ids, 'a', 'up', false)).toBeNull()
    expect(rankMove(ids, 'a', 'top', false)).toBeNull()
    expect(rankMove(ids, 'c', 'down', false)).toBeNull()
    expect(rankMove(ids, 'c', 'bottom', false)).toBeNull()
    expect(rankMove(ids, 'zzz', 'up', false)).toBeNull()
  })

  it('permet « en bas » depuis la dernière ligne chargée quand la suite existe', () => {
    expect(rankMove(ids, 'c', 'bottom', true)).toEqual({ index: 2, placement: { at: 'bottom' } })
  })
})

describe('moveTargets', () => {
  it('liste les autres groupes avec le nom du sprint ou celui du backlog', () => {
    const groups = [group('s1', [card('a', 'todo')]), group('s2', []), group(null, [])]

    expect(moveTargets(groups, 's1', 'Backlog')).toEqual([
      { key: 's2', label: 'Sprint s2' },
      { key: 'backlog', label: 'Backlog' },
    ])
  })
})

describe('groupDropId', () => {
  it('compose et relit la zone de dépôt', () => {
    expect(keyOfGroupDrop(groupDropId('s1'))).toBe('s1')
    expect(keyOfGroupDrop('row-1')).toBeNull()
  })
})
