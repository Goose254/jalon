// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchSearch, SEARCH_MIN_LENGTH } from '@/services/search/search.service'
import { SEARCH_KEYS } from '@/services/search/searchKeys'
import type { SearchHit } from '@/types/search/search.types'

/** Durée pendant laquelle un résultat reste frais : la même frappe ne repart pas aussitôt. */
const SEARCH_STALE_MS: number = 30_000

/**
 * Résultats de la recherche pour un texte déjà différé. Rien ne part sous deux caractères ; la requête du
 * texte précédent est annulée quand le texte change et ses résultats restent affichés en attendant.
 */
export const useSearchQuery = (
  text: string,
  projectIds: readonly string[],
): UseQueryResult<SearchHit[], Error> => {
  const query: string = text.trim()

  return useQuery<SearchHit[], Error>({
    queryKey: SEARCH_KEYS.results(query, projectIds),
    queryFn: ({ signal }: { signal: AbortSignal }): Promise<SearchHit[]> =>
      fetchSearch(query, projectIds, signal),
    enabled: query.length >= SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: SEARCH_STALE_MS,
    retry: false,
  })
}
