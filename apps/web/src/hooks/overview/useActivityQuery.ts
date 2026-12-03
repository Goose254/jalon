// -- Imports bibliothèques --
import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { fetchActivity } from '@/services/overview/activity.service'
import { OVERVIEW_KEYS } from '@/services/overview/overviewKeys'
import type { ActivityFilters, ActivityPage } from '@/types/overview/activity.types'

/** Le flux d'activité d'un projet (ou de tous les projets lus avec `null`), par pages à curseur. */
export const useActivityQuery = (
  projectId: string | null,
  filters: ActivityFilters,
): UseInfiniteQueryResult<InfiniteData<ActivityPage, string | null>, Error> =>
  useInfiniteQuery<
    ActivityPage,
    Error,
    InfiniteData<ActivityPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: OVERVIEW_KEYS.activity(projectId, filters),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<ActivityPage> =>
      fetchActivity(projectId, filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last: ActivityPage): string | null => last.nextCursor,
  })
