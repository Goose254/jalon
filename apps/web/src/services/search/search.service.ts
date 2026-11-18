// -- Imports internes --
import { parseSearchResults } from '@/schemas/search/search.schemas'
import { apiClient } from '@/services/api/client'
import type { SearchHit } from '@/types/search/search.types'

/** Longueur minimale d'une recherche, la même que celle de l'API. */
export const SEARCH_MIN_LENGTH: number = 2

/** Recherche dans les tickets et les pages lisibles, éventuellement limitée à des projets ; la requête est annulable. */
export const fetchSearch = async (
  query: string,
  projectIds: readonly string[],
  signal?: AbortSignal,
): Promise<SearchHit[]> =>
  parseSearchResults(
    await apiClient.get<unknown>('/search', {
      params: { q: query, project: [...projectIds], kind: 'all' },
      signal,
    }),
  )
