// -- Imports internes --
import type {
  AuditCategory,
  AuditEvent,
  AuditFilters,
  AuditPeriod,
} from '@/types/admin/audit.types'

/** Propriétés de la barre de filtres du journal */
export type AuditToolbarProps = {
  filters: AuditFilters
  onCategoryChange: (category: AuditCategory | 'all') => void
  onPeriodChange: (period: AuditPeriod) => void
}

/** Propriétés du tableau du journal */
export type AuditTableProps = {
  events: readonly AuditEvent[]
}

/** Propriétés de la cellule d'action */
export type AuditActionCellProps = {
  action: string
}

/** Propriétés de la cellule de cible */
export type AuditTargetCellProps = {
  event: AuditEvent
}
