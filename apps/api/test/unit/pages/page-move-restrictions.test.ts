import { describe, expect, it } from 'vitest'

import { unreadablePages } from '../../../src/pages/page-move-restrictions.js'

const lists = (entries: Record<string, string[]>): Map<string, Set<string>> =>
  new Map(Object.entries(entries).map(([id, users]) => [id, new Set(users)]))

describe('unreadablePages : les restrictions qui suivent une page vers un autre espace', () => {
  const readers = new Set(['ana', 'bob'])
  const reads = (userId: string): Promise<boolean> => Promise.resolve(readers.has(userId))

  it("ne retient aucune page quand un compte listé lit l'espace de destination", async () => {
    const result = await unreadablePages(
      [{ pageId: 'p1', view: ['p1'], edit: [] }],
      lists({ p1: ['cid', 'ana'] }),
      lists({}),
      reads,
    )

    expect(result).toEqual([])
  })

  it('retient la page dont la liste ne compte que des comptes qui ne lisent pas la destination', async () => {
    const result = await unreadablePages(
      [{ pageId: 'p1', view: ['p1'], edit: [] }],
      lists({ p1: ['cid', 'dan'] }),
      lists({}),
      reads,
    )

    expect(result).toEqual(['p1'])
  })

  it("compte une liste d'édition comme une liste de lecture", async () => {
    const result = await unreadablePages(
      [{ pageId: 'p2', view: [], edit: ['p2'] }],
      lists({}),
      lists({ p2: ['dan'] }),
      reads,
    )

    expect(result).toEqual(['p2'])
  })

  it('exige un compte présent sur toutes les listes qui pèseront sur la page', async () => {
    const rows = [{ pageId: 'p3', view: ['parent', 'p3'], edit: [] }]

    expect(
      await unreadablePages(rows, lists({ parent: ['ana'], p3: ['bob'] }), lists({}), reads),
    ).toEqual(['p3'])
    expect(
      await unreadablePages(rows, lists({ parent: ['ana', 'bob'], p3: ['bob'] }), lists({}), reads),
    ).toEqual([])
  })
})
