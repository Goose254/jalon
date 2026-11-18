// -- Imports internes --
import { parsePageOrphans } from '@/schemas/spaces/spaces.schemas'
import { apiClient } from '@/services/api/client'
import type { PageOrphan } from '@/types/spaces/spaces.types'

/** Pages dont la restriction ne laisse plus aucun lecteur. */
export const fetchPageOrphans = async (): Promise<PageOrphan[]> =>
  parsePageOrphans(await apiClient.get<unknown>('/admin/page-orphans'))

/** Lève la restriction d'une page orpheline ; le motif est journalisé. */
export const unrestrictOrphan = async (pageId: string, reason: string): Promise<void> => {
  await apiClient.post<void>(`/admin/page-orphans/${encodeURIComponent(pageId)}/unrestrict`, {
    reason,
  })
}
