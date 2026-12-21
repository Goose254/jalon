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

describe('dernière modification avant', () => {
  it('lit la date, la relaie à la requête et la garde dans l adresse ; écarte une date invalide', () => {
    expect(parse('updatedBefore=2026-11-26')).toEqual({ updatedBefore: '2026-11-26' })
    expect(parse('updatedBefore=hier')).toEqual({})
    expect(requestParams({ updatedBefore: '2026-11-26' })).toEqual({ updatedBefore: '2026-11-26' })
    expect(writeFilters(new URLSearchParams(''), { updatedBefore: '2026-11-26' }).toString()).toBe(
      'updatedBefore=2026-11-26',
    )
  })
})

describe('filtres de planification', () => {
  it('lit la version, le sprint, l estimation et les tris par rang et par points', () => {
    expect(
      parse('version=v1&version=none&sprint=none&hasPoints=false&sort=points&order=asc'),
    ).toEqual({
      version: ['v1', 'none'],
      sprint: ['none'],
      hasPoints: false,
      sort: 'points',
      order: 'asc',
    })
    expect(parse('hasPoints=true&sort=rank').hasPoints).toBe(true)
    expect(parse('hasPoints=peut-etre')).toEqual({})
  })

  it('garde hasPoints=false dans l adresse et la requête, contrairement aux autres cases décochées', () => {
    expect(compactFilters({ hasPoints: false, watching: false })).toEqual({ hasPoints: false })
    expect(
      writeFilters(new URLSearchParams(''), { hasPoints: false, version: ['none'] }).toString(),
    ).toBe('hasPoints=false&version=none')
    expect(requestParams({ hasPoints: false, sprint: ['s1'] })).toEqual({
      hasPoints: 'false',
      sprint: ['s1'],
    })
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

describe('sous-tâches dans les filtres', () => {
  it('lit « afficher les sous-tâches » et « avec ou sans sous-tâches » dans l adresse, et les écrit', () => {
    expect(parse('subtasks=true&hasSubtasks=false')).toEqual({ subtasks: true, hasSubtasks: false })
    expect(parse('subtasks=false&hasSubtasks=maybe')).toEqual({})

    const search = writeFilters(new URLSearchParams(), { subtasks: true, hasSubtasks: true })

    expect(search.get('subtasks')).toBe('true')
    expect(search.get('hasSubtasks')).toBe('true')
    expect(requestParams({ hasSubtasks: false })).toEqual({ hasSubtasks: 'false' })
  })

  it('« sans sous-tâche » est un filtre ; « afficher les sous-tâches » est un réglage de vue, pas un filtre', () => {
    expect(compactFilters({ hasSubtasks: false })).toEqual({ hasSubtasks: false })
    expect(hasFilters({ hasSubtasks: false })).toBe(true)
    expect(hasFilters({ subtasks: true })).toBe(false)
  })
})

describe('filtres des tickets archivés et des tickets terminés depuis longtemps', () => {
  it("lit archived (only ou all) et doneBefore, écarte le reste, et les réécrit dans l'adresse", () => {
    expect(parse('archived=only&doneBefore=2026-11-19')).toEqual({
      archived: 'only',
      doneBefore: '2026-11-19',
    })
    expect(parse('archived=all')).toEqual({ archived: 'all' })
    expect(parse('archived=exclude&doneBefore=hier')).toEqual({})
    const written = writeFilters(new URLSearchParams('tab=x'), {
      archived: 'only',
      doneBefore: '2026-11-19',
    })
    expect(written.toString()).toBe('tab=x&archived=only&doneBefore=2026-11-19')
    expect(hasFilters({ archived: 'all' })).toBe(true)
  })
})
