// -- Imports bibliothèques --
import { useMemo } from 'react'
import { useNavigate, type NavigateFunction } from 'react-router'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import { resolvePageRef } from '@/components/ui/organisms/editor/page/resolvePageRef'
import type {
  PageRefOption,
  PageRefOptions,
  ResolvedPageRef,
} from '@/components/ui/organisms/types/pageEditor.types'
import { spacePagePath } from '@/router/constants'
import { fetchSearch, SEARCH_MIN_LENGTH } from '@/services/search/search.service'
import type { SearchHit } from '@/types/search/search.types'

/** Pages proposées à la saisie de `[[` hors d'une page : la recherche du serveur, qui ne rend que des pages lisibles. */
const searchPages = async (query: string): Promise<PageRefOption[]> => {
  const typed: string = query.trim()
  if (typed.length < SEARCH_MIN_LENGTH) {
    return []
  }
  try {
    return (await fetchSearch(typed, []))
      .filter((hit: SearchHit): boolean => hit.kind === 'page')
      .map((hit: SearchHit): PageRefOption => ({
        id: hit.kind === 'page' ? hit.id : '',
        title: hit.title,
      }))
  } catch {
    return []
  }
}

/** Réglage de la citation de pages pour un éditeur de ticket : même résolution et même ouverture que dans une page. */
export const usePageRefOptions = (): PageRefOptions => {
  const client: QueryClient = useQueryClient()
  const navigate: NavigateFunction = useNavigate()

  return useMemo(
    (): PageRefOptions => ({
      searchPages,
      resolvePage: (id: string): Promise<ResolvedPageRef | null> => resolvePageRef(client, id),
      openPage: (page: ResolvedPageRef): void =>
        void navigate(spacePagePath(page.spaceKey, page.id)),
    }),
    [client, navigate],
  )
}
