// -- Imports internes --
import { parseSearchResults } from '@/schemas/search/search.schemas'
import { apiClient } from '@/services/api/client'
import type { SearchHit } from '@/types/search/search.types'

/** Longueur minimale d'une recherche, la même que celle de l'API. */
export const SEARCH_MIN_LENGTH: number = 2

/** Vrai quand la saisie peut partir : deux caractères au moins, ou un chiffre seul, qui désigne un numéro de ticket. */
export const isSearchable = (query: string): boolean =>
  query.length >= SEARCH_MIN_LENGTH || /^[0-9]$/.test(query)

/**
 * Recherche dans les tickets et les pages lisibles, éventuellement limitée à des projets ; la requête est annulable.
 * Dans un projet (`context`), un numéro seul désigne d'abord le ticket de ce projet.
 */
export const fetchSearch = async (
  query: string,
  projectIds: readonly string[],
  signal?: AbortSignal,
  context?: string,
): Promise<SearchHit[]> =>
  parseSearchResults(
    await apiClient.get<unknown>('/search', {
      params: {
        q: query,
        project: [...projectIds],
        kind: 'all',
        ...(context === undefined ? {} : { context }),
      },
      signal,
    }),
  )
