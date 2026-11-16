// -- Imports bibliothèques --
import {
  keepPreviousData,
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query'

// -- Imports internes --
import { ADMIN_KEYS } from '@/services/admin/adminKeys'
import { fetchAuditPage } from '@/services/admin/audit.service'
import type { AuditFilters, AuditPage } from '@/types/admin/audit.types'

/** Journal d'audit par pages à curseur ; « charger plus » demande la page suivante. */
export const useAuditQuery = (
  filters: AuditFilters,
): UseInfiniteQueryResult<InfiniteData<AuditPage, string | null>, Error> =>
  useInfiniteQuery<
    AuditPage,
    Error,
    InfiniteData<AuditPage, string | null>,
    readonly unknown[],
    string | null
  >({
    queryKey: ADMIN_KEYS.audit(filters),
    queryFn: ({ pageParam }: { pageParam: string | null }): Promise<AuditPage> =>
      fetchAuditPage(filters, pageParam),
    initialPageParam: null,
    getNextPageParam: (last: AuditPage): string | null => last.nextCursor,
    placeholderData: keepPreviousData,
  })
