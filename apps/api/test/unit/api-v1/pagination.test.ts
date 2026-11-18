import { describe, expect, it } from 'vitest'

import { paginateList } from '../../../src/api-v1/core/pagination.js'

const items = ['d', 'a', 'c', 'b', 'e'].map((id) => ({ id }))
const keyOf = (item: { id: string }): string => item.id

describe('pagination par curseur des listes bornées', () => {
  it('trie par la clé, coupe à la limite et rend le curseur de la suite', () => {
    const first = paginateList(items, { limit: 2 }, keyOf)

    expect(first.items.map(keyOf)).toEqual(['a', 'b'])
    expect(first.nextCursor).not.toBeNull()
    const second = paginateList(items, { limit: 2, cursor: first.nextCursor as string }, keyOf)
    expect(second.items.map(keyOf)).toEqual(['c', 'd'])
    const third = paginateList(items, { limit: 2, cursor: second.nextCursor as string }, keyOf)
    expect(third).toEqual({ items: [{ id: 'e' }], nextCursor: null })
  })

  it('rend tout et aucun curseur quand la limite suffit', () => {
    expect(paginateList(items, { limit: 5 }, keyOf).nextCursor).toBeNull()
    expect(paginateList([], { limit: 5 }, keyOf)).toEqual({ items: [], nextCursor: null })
  })

  it('refuse un curseur illisible', () => {
    for (const cursor of [
      'pasbase64!',
      Buffer.from('nope').toString('base64url'),
      Buffer.from('{"k":1}').toString('base64url'),
    ]) {
      expect(() => paginateList(items, { limit: 2, cursor }, keyOf), cursor).toThrow()
    }
  })

  it('reprend après un élément disparu entre deux pages', () => {
    const first = paginateList(items, { limit: 2 }, keyOf)
    const without = items.filter((item) => item.id !== 'b')

    expect(
      paginateList(without, { limit: 5, cursor: first.nextCursor as string }, keyOf).items.map(
        keyOf,
      ),
    ).toEqual(['c', 'd', 'e'])
  })
})
