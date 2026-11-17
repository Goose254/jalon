import { describe, expect, it } from 'vitest'

import {
  compactFilters,
  filtersFromSearch,
  hasFilters,
  patchFilters,
  requestParams,
  withDefaults,
  writeFilters,
} from '@/utils/issueFilters.utils'

const parse = (query: string) => filtersFromSearch(new URLSearchParams(query))

describe('filtersFromSearch', () => {
  it('lit les listes répétées, les dates, les champs personnalisés et le tri', () => {
    expect(
      parse(
        'status=s1&status=s2&priority=high&category=todo&assignee=me&label=api&parent=none&dueAfter=2026-11-01&dueBefore=2026-11-30&watching=true&q=%20login%20&sort=updated&order=asc&cf.client=ACME',
      ),
    ).toEqual({
      status: ['s1', 's2'],
      priority: ['high'],
      category: ['todo'],
      assignee: ['me'],
      label: ['api'],
      parent: 'none',
      dueAfter: '2026-11-01',
      dueBefore: '2026-11-30',
      watching: true,
      q: 'login',
      sort: 'updated',
      order: 'asc',
      cf: { client: 'ACME' },
    })
  })

  it("écarte ce que l'API refuserait : priorité, tri, date ou valeur vide inconnus", () => {
    expect(
      parse(
        'priority=urgent&category=blocked&sort=title&order=up&dueAfter=demain&status=&q=%20&watching=false',
      ),
    ).toEqual({})
  })
})

describe('writeFilters', () => {
  it("remplace les filtres de l'adresse et garde les autres paramètres", () => {
    const next = writeFilters(new URLSearchParams('vue=created&status=old&cf.a=1'), {
      status: ['s1', 's2'],
      cf: { b: '2' },
      sort: 'priority',
    })

    expect(next.toString()).toBe('vue=created&status=s1&status=s2&cf.b=2&sort=priority')
  })

  it('fait le trajet aller-retour', () => {
    const filters = { priority: ['low' as const], label: ['a', 'b'], watching: true, q: 'x y' }

    expect(filtersFromSearch(writeFilters(new URLSearchParams(), filters))).toEqual(filters)
  })
})

describe('requestParams', () => {
  it('répète les listes, aplatit les champs personnalisés et écrit les booléens', () => {
    expect(
      requestParams({ status: ['a', 'b'], watching: true, cf: { client: 'ACME' }, q: 'x' }),
    ).toEqual({
      status: ['a', 'b'],
      watching: 'true',
      'cf.client': 'ACME',
      q: 'x',
    })
  })
})

describe('compactFilters et patchFilters', () => {
  it('retire les valeurs vides', () => {
    expect(compactFilters({ status: [], q: '', watching: false, cf: {}, parent: 'none' })).toEqual({
      parent: 'none',
    })
  })

  it('un patch vide retire le filtre, sinon il le remplace', () => {
    expect(patchFilters({ status: ['a'], q: 'x' }, { status: [], priority: ['high'] })).toEqual({
      q: 'x',
      priority: ['high'],
    })
  })
})

describe('hasFilters et withDefaults', () => {
  it('ne compte pas le tri comme un filtre', () => {
    expect(hasFilters({ sort: 'created', order: 'asc' })).toBe(false)
    expect(hasFilters({ q: 'x' })).toBe(true)
  })

  it("laisse l'adresse l'emporter sur les valeurs de départ", () => {
    expect(
      withDefaults({ category: ['todo', 'in_progress'], assignee: ['me'] }, { category: ['done'] }),
    ).toEqual({
      category: ['done'],
      assignee: ['me'],
    })
  })
})
