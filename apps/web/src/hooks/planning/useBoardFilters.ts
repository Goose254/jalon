// -- Imports bibliothèques --
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

// -- Imports internes --
import type { BoardFiltersState } from '@/hooks/planning/types'
import type { BoardFilters, BoardLaneMode } from '@/types/planning/board.types'
import {
  boardFiltersFromSearch,
  LANES_PARAM,
  laneModeFromSearch,
  withBoardParam,
  withoutBoardFilters,
} from '@/utils/boardFilters.utils'

/**
 * Filtres du tableau et regroupement en lignes portés par l'adresse (`?assignee=me&epic=...&lignes=epic`) : un
 * tableau se partage et survit à un rechargement. Chaque changement remplace l'entrée d'historique.
 */
export const useBoardFilters = (): BoardFiltersState => {
  const [search, setSearch] = useSearchParams()
  const filters: BoardFilters = useMemo(
    (): BoardFilters => boardFiltersFromSearch(search),
    [search],
  )

  return {
    filters,
    labelText: search.get('label') ?? '',
    lanes: laneModeFromSearch(search),
    active: Object.keys(filters).length > 0,
    set: (name: keyof BoardFilters, value: string): void =>
      setSearch(withBoardParam(search, name, value), { replace: true }),
    setLanes: (mode: BoardLaneMode): void =>
      setSearch(withBoardParam(search, LANES_PARAM, mode), { replace: true }),
    clear: (): void => setSearch(withoutBoardFilters(search), { replace: true }),
  }
}
