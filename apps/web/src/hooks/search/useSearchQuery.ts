// -- Imports bibliothèques --
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchSearch, isSearchable } from '@/services/search/search.service'
import { SEARCH_KEYS } from '@/services/search/searchKeys'
import type { SearchHit } from '@/types/search/search.types'

/** Durée pendant laquelle un résultat reste frais : la même frappe ne repart pas aussitôt. */
const SEARCH_STALE_MS: number = 30_000

/**
 * Résultats de la recherche pour un texte déjà différé. Rien ne part sous deux caractères, sauf un chiffre seul (un
 * numéro de ticket) ; la requête du texte précédent est annulée quand le texte change et ses résultats restent
 * affichés en attendant. `context` est le projet ouvert : un numéro seul y désigne d'abord son ticket.
 */
export const useSearchQuery = (
  text: string,
  projectIds: readonly string[],
  context?: string,
): UseQueryResult<SearchHit[], Error> => {
  const query: string = text.trim()

  return useQuery<SearchHit[], Error>({
    queryKey: SEARCH_KEYS.results(query, projectIds, context),
    queryFn: ({ signal }: { signal: AbortSignal }): Promise<SearchHit[]> =>
      fetchSearch(query, projectIds, signal, context),
    enabled: isSearchable(query),
    placeholderData: keepPreviousData,
    staleTime: SEARCH_STALE_MS,
    retry: false,
  })
}
