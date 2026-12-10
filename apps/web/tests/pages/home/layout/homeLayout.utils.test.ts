import { DEFAULT_HOME_LAYOUT, HOME_FILTER_BLOCKS_MAX, type HomeLayout } from '@jalon/shared'
import { describe, expect, it } from 'vitest'

import {
  addBlock,
  canMove,
  hiddenBlocks,
  hideBlock,
  isDefaultLayout,
  moveBlock,
  moveToOtherColumn,
  normaliseLayout,
  placeBlock,
} from '@/pages/home/layout/homeLayout.utils'

const types = (layout: HomeLayout): string[][] =>
  layout.columns.map((column) => column.map((ref) => ref.type))

const filterId = (n: number): string => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`

describe("disposition de l'accueil : fonctions pures", () => {
  it('monte et descend un bloc dans sa colonne, sans rien changer aux bords', () => {
    const down: HomeLayout = moveBlock(DEFAULT_HOME_LAYOUT, 'assigned', 'down')

    expect(types(down)[0]).toEqual(['activity', 'assigned'])
    expect(moveBlock(down, 'assigned', 'down')).toBe(down)
    expect(moveBlock(DEFAULT_HOME_LAYOUT, 'notifications', 'up')).toBe(DEFAULT_HOME_LAYOUT)
    expect(canMove(DEFAULT_HOME_LAYOUT, 'assigned', 'up')).toBe(false)
    expect(canMove(DEFAULT_HOME_LAYOUT, 'assigned', 'down')).toBe(true)
  })

  it("en une colonne, l'ordre est la première colonne puis la seconde, et chaque pas change l'ordre vu", () => {
    const crossed: HomeLayout = moveBlock(DEFAULT_HOME_LAYOUT, 'activity', 'down', true)
    const back: HomeLayout = moveBlock(crossed, 'activity', 'up', true)
    const seen = (layout: HomeLayout): string[] => types(layout).flat()

    expect(types(crossed)).toEqual([
      ['assigned'],
      ['notifications', 'activity', 'watched', 'sprints', 'pages', 'recents'],
    ])
    expect(seen(crossed).slice(0, 3)).toEqual(['assigned', 'notifications', 'activity'])
    expect(seen(back)).toEqual(seen(DEFAULT_HOME_LAYOUT))
    expect(canMove(DEFAULT_HOME_LAYOUT, 'recents', 'down', true)).toBe(false)
    expect(canMove(DEFAULT_HOME_LAYOUT, 'notifications', 'up', true)).toBe(true)
    expect(canMove({ v: 1, columns: [[{ type: 'due' }], []] }, 'due', 'down', true)).toBe(false)
  })

  it("passe un bloc dans l'autre colonne au même rang, ou à la fin", () => {
    expect(types(moveToOtherColumn(DEFAULT_HOME_LAYOUT, 'watched'))).toEqual([
      ['assigned', 'watched', 'activity'],
      ['notifications', 'sprints', 'pages', 'recents'],
    ])
    expect(types(moveToOtherColumn(DEFAULT_HOME_LAYOUT, 'activity'))[1]?.[1]).toBe('activity')
  })

  it('un dépôt pose le bloc au rang de celui sur lequel il tombe, ou à la fin de la colonne', () => {
    expect(types(placeBlock(DEFAULT_HOME_LAYOUT, 'assigned', 0, 1))[0]).toEqual([
      'activity',
      'assigned',
    ])
    expect(types(placeBlock(DEFAULT_HOME_LAYOUT, 'recents', 0, 0))[0]).toEqual([
      'recents',
      'assigned',
      'activity',
    ])
    expect(types(placeBlock(DEFAULT_HOME_LAYOUT, 'assigned', 1, 99))[1]?.at(-1)).toBe('assigned')
    expect(placeBlock(DEFAULT_HOME_LAYOUT, 'activity', 0, 1)).toBe(DEFAULT_HOME_LAYOUT)
  })

  it('masque un bloc, qui revient dans les blocs à ajouter, les échéances en tête', () => {
    const hidden: HomeLayout = hideBlock(DEFAULT_HOME_LAYOUT, 'sprints')

    expect(types(hidden)[1]).not.toContain('sprints')
    expect(hiddenBlocks(hidden, ['assigned', 'sprints', 'due'])).toEqual(['due', 'sprints'])
    expect(hiddenBlocks(DEFAULT_HOME_LAYOUT, ['assigned', 'due'])).toEqual(['due'])
  })

  it('ajoute en tête de la première colonne, une seule fois, et borne les filtres', () => {
    const added: HomeLayout = addBlock(DEFAULT_HOME_LAYOUT, { type: 'due' })
    let filters: HomeLayout = DEFAULT_HOME_LAYOUT
    for (let i = 0; i < HOME_FILTER_BLOCKS_MAX + 2; i += 1) {
      filters = addBlock(filters, { type: 'filter', filterId: filterId(i) })
    }

    expect(types(added)[0]).toEqual(['due', 'assigned', 'activity'])
    expect(addBlock(added, { type: 'due' })).toBe(added)
    expect(filters.columns[0].filter((ref) => ref.type === 'filter')).toHaveLength(
      HOME_FILTER_BLOCKS_MAX,
    )
  })

  it("ne garde que les blocs connus de l'interface et reconnaît la disposition d'origine", () => {
    const layout: HomeLayout = {
      v: 1,
      columns: [[{ type: 'due' }, { type: 'filter', filterId: filterId(1) }], [{ type: 'pages' }]],
    }

    expect(types(normaliseLayout(layout, ['pages']))).toEqual([['filter'], ['pages']])
    expect(isDefaultLayout(DEFAULT_HOME_LAYOUT)).toBe(true)
    expect(isDefaultLayout(layout)).toBe(false)
  })
})
