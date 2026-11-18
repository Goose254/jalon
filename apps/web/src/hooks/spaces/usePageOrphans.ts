// -- Imports bibliothèques --
import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { useSpaceMutation } from '@/hooks/spaces/useSpaceMutation'
import { fetchPageOrphans, unrestrictOrphan } from '@/services/spaces/pageOrphans.service'
import { SPACE_KEYS } from '@/services/spaces/spaceKeys'
import type { PageOrphan } from '@/types/spaces/spaces.types'

/** Pages dont la restriction ne laisse plus aucun lecteur. */
export const usePageOrphansQuery = (): UseQueryResult<PageOrphan[], Error> =>
  useQuery<PageOrphan[], Error>({ queryKey: SPACE_KEYS.orphans, queryFn: fetchPageOrphans })

/** Levée de la restriction d'une page orpheline : le motif est exigé et journalisé. */
export const useUnrestrictOrphan = (): UseMutationResult<
  void,
  Error,
  { pageId: string; reason: string }
> =>
  useSpaceMutation(({ pageId, reason }: { pageId: string; reason: string }): Promise<void> =>
    unrestrictOrphan(pageId, reason),
  )
