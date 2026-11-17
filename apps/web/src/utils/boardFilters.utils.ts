// -- Imports internes --
import type { BoardFilters, BoardLaneMode } from '@/types/planning/board.types'

/** Paramètres de l'adresse qui portent les filtres du tableau, avec celui des lignes. */
export const BOARD_PARAMS = ['assignee', 'epic', 'type', 'label', 'q'] as const
export const LANES_PARAM: string = 'lignes'

const LANE_MODES: readonly BoardLaneMode[] = ['none', 'epic', 'assignee']

/** Filtres lus dans l'adresse ; une valeur vide ne filtre pas. */
export const boardFiltersFromSearch = (search: URLSearchParams): BoardFilters => {
  const filters: BoardFilters = {}
  for (const name of BOARD_PARAMS) {
    const value: string = (search.get(name) ?? '').trim()
    if (value !== '') {
      filters[name] = value
    }
  }

  return filters
}

/** Regroupement en lignes lu dans l'adresse ; aucun par défaut. */
export const laneModeFromSearch = (search: URLSearchParams): BoardLaneMode => {
  const value: string | null = search.get(LANES_PARAM)

  return LANE_MODES.find((mode: BoardLaneMode): boolean => mode === value) ?? 'none'
}

/** Adresse avec le filtre changé : une valeur vide retire le paramètre. */
export const withBoardParam = (
  search: URLSearchParams,
  name: string,
  value: string,
): URLSearchParams => {
  const next: URLSearchParams = new URLSearchParams(search)
  if (value === '' || (name === LANES_PARAM && value === 'none')) {
    next.delete(name)
  } else {
    next.set(name, value)
  }

  return next
}

/** Adresse sans aucun filtre du tableau ; le regroupement en lignes reste. */
export const withoutBoardFilters = (search: URLSearchParams): URLSearchParams => {
  const next: URLSearchParams = new URLSearchParams(search)
  for (const name of BOARD_PARAMS) {
    next.delete(name)
  }

  return next
}
