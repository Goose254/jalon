// -- Imports internes --
import { parseAuditPage } from '@/schemas/admin/audit.schemas'
import { apiClient } from '@/services/api/client'
import type { AuditFilters, AuditPage } from '@/types/admin/audit.types'

/** Taille d'une page du journal. */
export const AUDIT_PAGE_SIZE: number = 50

const DAY_MS: number = 24 * 60 * 60 * 1000

/** Une page du journal, la plus récente d'abord ; la période part de l'instant de la demande. */
export const fetchAuditPage = async (
  filters: AuditFilters,
  cursor: string | null,
  now: Date = new Date(),
): Promise<AuditPage> =>
  parseAuditPage(
    await apiClient.get<unknown>('/admin/audit-events', {
      params: {
        category: filters.category === 'all' ? undefined : filters.category,
        from: new Date(now.getTime() - Number(filters.period) * DAY_MS).toISOString(),
        cursor,
        limit: AUDIT_PAGE_SIZE,
      },
    }),
  )
