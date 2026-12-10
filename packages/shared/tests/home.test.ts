import { describe, expect, it } from 'vitest'

import {
  DEFAULT_HOME_LAYOUT,
  HOME_FILTER_BLOCKS_MAX,
  homeLayoutSchema,
  readHomeLayout,
} from '../src/home.js'

const filter = (n: number): { type: 'filter'; filterId: string } => ({
  type: 'filter',
  filterId: `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`,
})

describe("disposition de l'accueil", () => {
  it("la disposition d'origine est valide et ne porte pas les blocs ajoutés depuis", () => {
    expect(homeLayoutSchema.safeParse(DEFAULT_HOME_LAYOUT).success).toBe(true)
    expect(DEFAULT_HOME_LAYOUT.columns.flat().map((ref) => ref.type)).not.toContain('due')
  })

  it('refuse un doublon, un type inconnu, trop de filtres ou une version inconnue', () => {
    const twice = { v: 1, columns: [[{ type: 'due' }], [{ type: 'due' }]] }
    const unknown = { v: 1, columns: [[{ type: 'weather' }], []] }
    const filters = {
      v: 1,
      columns: [Array.from({ length: HOME_FILTER_BLOCKS_MAX + 1 }, (_, i) => filter(i)), []],
    }
    const later = { v: 2, columns: [[], []] }

    for (const layout of [twice, unknown, filters, later]) {
      expect(homeLayoutSchema.safeParse(layout).success).toBe(false)
    }
  })

  it('lit sans erreur : forme abîmée, référence inconnue, doublon et filtre en trop sont écartés', () => {
    expect(readHomeLayout(null)).toEqual(DEFAULT_HOME_LAYOUT)
    expect(readHomeLayout({ v: 9 })).toEqual(DEFAULT_HOME_LAYOUT)
    expect(
      readHomeLayout({
        v: 1,
        columns: [
          [{ type: 'due' }, { type: 'weather' }, filter(1), filter(1)],
          [{ type: 'due' }, ...Array.from({ length: 8 }, (_, i) => filter(i + 2))],
        ],
      }),
    ).toEqual({
      v: 1,
      columns: [
        [{ type: 'due' }, filter(1)],
        Array.from({ length: HOME_FILTER_BLOCKS_MAX - 1 }, (_, i) => filter(i + 2)),
      ],
    })
  })
})
