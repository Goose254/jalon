import { describe, expect, it } from 'vitest'

import {
  boardFiltersFromSearch,
  laneModeFromSearch,
  withBoardParam,
  withoutBoardFilters,
} from '@/utils/boardFilters.utils'

describe('boardFiltersFromSearch', () => {
  it("lit les filtres de l'adresse et ignore le reste et les valeurs vides", () => {
    const search = new URLSearchParams(
      'assignee=me&epic=none&type=t1&label=ui&q=%20%20&lignes=epic&autre=1',
    )

    expect(boardFiltersFromSearch(search)).toEqual({
      assignee: 'me',
      epic: 'none',
      type: 't1',
      label: ['ui'],
    })
  })

  it('lit plusieurs étiquettes séparées par des virgules, sans blancs ni doublon', () => {
    expect(
      boardFiltersFromSearch(new URLSearchParams('label=front%2C%20api%2C%2Cfront%2C')),
    ).toEqual({ label: ['front', 'api'] })
    expect(boardFiltersFromSearch(new URLSearchParams('label=%2C%20'))).toEqual({})
  })
})

describe('laneModeFromSearch', () => {
  it('connaît les regroupements et retombe sur aucun', () => {
    expect(laneModeFromSearch(new URLSearchParams('lignes=epic'))).toBe('epic')
    expect(laneModeFromSearch(new URLSearchParams('lignes=assignee'))).toBe('assignee')
    expect(laneModeFromSearch(new URLSearchParams('lignes=autre'))).toBe('none')
    expect(laneModeFromSearch(new URLSearchParams())).toBe('none')
  })
})

describe('withBoardParam', () => {
  it('pose un paramètre, le retire quand la valeur est vide, garde les autres', () => {
    const search = new URLSearchParams('assignee=me&lignes=epic')

    expect(withBoardParam(search, 'q', 'bug').toString()).toBe('assignee=me&lignes=epic&q=bug')
    expect(withBoardParam(search, 'assignee', '').toString()).toBe('lignes=epic')
    expect(withBoardParam(search, 'lignes', 'none').toString()).toBe('assignee=me')
  })
})

describe('withoutBoardFilters', () => {
  it('retire les filtres et garde le regroupement', () => {
    const search = new URLSearchParams('assignee=me&q=x&lignes=epic')

    expect(withoutBoardFilters(search).toString()).toBe('lignes=epic')
  })
})
