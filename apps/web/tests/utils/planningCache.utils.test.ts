import { describe, expect, it } from 'vitest'

import {
  dropPlacement,
  moveCardInBoard,
  moveRowInBacklog,
  replaceCard,
  replaceRow,
} from '@/utils/planningCache.utils'
import { backlog, board, card, column, group } from '@tests/utils/planningFixtures'

describe('dropPlacement', () => {
  const ids = ['a', 'b', 'c']

  it('place avant ou après le ticket survolé, dans la liste privée du ticket tenu', () => {
    expect(dropPlacement(ids, 'a', 'c', false)).toEqual({ index: 1, placement: { before: 'c' } })
    expect(dropPlacement(ids, 'a', 'c', true)).toEqual({ index: 2, placement: { after: 'c' } })
    expect(dropPlacement(ids, 'c', 'a', false)).toEqual({ index: 0, placement: { before: 'a' } })
  })

  it('place en bas sur le fond de la liste ou sur un ticket inconnu', () => {
    expect(dropPlacement(ids, 'x', null, false)).toEqual({ index: 3, placement: { at: 'bottom' } })
    expect(dropPlacement(ids, 'a', 'zzz', false)).toEqual({ index: 2, placement: { at: 'bottom' } })
  })
})

describe('moveCardInBoard', () => {
  const base = board([
    column('todo', [card('a', 'todo', { points: 3 }), card('b', 'todo')]),
    column('doing', [card('c', 'doing')]),
  ])

  it('change la carte de colonne, son statut, les nombres et les points', () => {
    const next = moveCardInBoard(base, 'a', 'doing', 0)

    expect(next.columns[0]!.issues.map((i) => i.id)).toEqual(['b'])
    expect(next.columns[1]!.issues.map((i) => i.id)).toEqual(['a', 'c'])
    expect(next.columns[1]!.issues[0]!.status.id).toBe('doing')
    expect(next.columns.map((c) => c.total)).toEqual([1, 2])
    expect(next.columns.map((c) => c.points)).toEqual([0, 3])
  })

  it('classe dans la même colonne sans toucher aux nombres', () => {
    const next = moveCardInBoard(base, 'a', 'todo', 1)

    expect(next.columns[0]!.issues.map((i) => i.id)).toEqual(['b', 'a'])
    expect(next.columns[0]!.total).toBe(2)
  })

  it("laisse le tableau tel quel quand la carte ou la colonne n'existe pas", () => {
    expect(moveCardInBoard(base, 'zzz', 'doing', 0)).toBe(base)
    expect(moveCardInBoard(base, 'a', 'zzz', 0)).toBe(base)
  })

  it('ne modifie pas le tableau reçu', () => {
    moveCardInBoard(base, 'a', 'doing', 0)

    expect(base.columns[0]!.issues).toHaveLength(2)
  })
})

describe('replaceCard', () => {
  it('remplace la carte par la copie du serveur', () => {
    const base = board([column('todo', [card('a', 'todo')])])
    const next = replaceCard(base, card('a', 'todo', { version: 5 }))

    expect(next.columns[0]!.issues[0]!.version).toBe(5)
  })
})

describe('moveRowInBacklog', () => {
  const base = backlog([
    group('s1', [card('a', 'todo', { points: 2 }), card('b', 'todo')]),
    group(null, [card('c', 'todo')]),
  ])

  it("range la ligne dans l'autre groupe et lui donne le sprint du groupe", () => {
    const next = moveRowInBacklog(base, 'a', null, 1)

    expect(next.groups[0]!.issues.map((i) => i.id)).toEqual(['b'])
    expect(next.groups[1]!.issues.map((i) => i.id)).toEqual(['c', 'a'])
    expect(next.groups[1]!.issues[1]!.sprint).toBeNull()
    expect(next.groups.map((g) => g.total)).toEqual([1, 2])
    expect(next.groups.map((g) => g.points)).toEqual([0, 2])

    const back = moveRowInBacklog(next, 'c', 's1', 0)
    expect(back.groups[0]!.issues[0]!.sprint).toEqual({
      id: 's1',
      name: 'Sprint s1',
      state: 'planned',
    })
  })

  it('classe dans le même groupe', () => {
    const next = moveRowInBacklog(base, 'a', 's1', 1)

    expect(next.groups[0]!.issues.map((i) => i.id)).toEqual(['b', 'a'])
  })

  it('laisse le backlog tel quel pour une ligne inconnue', () => {
    expect(moveRowInBacklog(base, 'zzz', null, 0)).toBe(base)
  })
})

describe('replaceRow', () => {
  it('remplace la ligne par la copie du serveur', () => {
    const base = backlog([group(null, [card('a', 'todo')])])

    expect(replaceRow(base, card('a', 'todo', { version: 3 })).groups[0]!.issues[0]!.version).toBe(
      3,
    )
  })
})
