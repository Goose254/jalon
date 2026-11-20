// -- Imports bibliothèques --
import { ISSUE_LABELS_MAX } from '@jalon/shared'

// -- Imports internes --
import type { BoardFilters, BoardLaneMode } from '@/types/planning/board.types'

/** Paramètres de l'adresse qui portent les filtres du tableau, avec celui des lignes. */
export const BOARD_PARAMS = ['assignee', 'epic', 'type', 'label', 'q'] as const
export const LANES_PARAM: string = 'lignes'

const LANE_MODES: readonly BoardLaneMode[] = ['none', 'epic', 'assignee']

/** Étiquettes d'une saisie séparées par des virgules : sans blancs, sans doublon, au plus `ISSUE_LABELS_MAX`. */
export const labelsOf = (text: string): string[] =>
  [
    ...new Set(
      text
        .split(',')
        .map((part: string): string => part.trim())
        .filter((part: string): boolean => part !== ''),
    ),
  ].slice(0, ISSUE_LABELS_MAX)

/** Filtres lus dans l'adresse ; une valeur vide ne filtre pas, les étiquettes se séparent par des virgules. */
export const boardFiltersFromSearch = (search: URLSearchParams): BoardFilters => {
  const filters: BoardFilters = {}
  for (const name of BOARD_PARAMS) {
    const value: string = (search.get(name) ?? '').trim()
    if (name === 'label') {
      const labels: string[] = labelsOf(value)
      if (labels.length > 0) {
        filters.label = labels
      }
    } else if (value !== '') {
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
  if (value.trim() === '' || (name === LANES_PARAM && value === 'none')) {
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
