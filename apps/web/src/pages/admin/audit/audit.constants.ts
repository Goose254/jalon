// -- Imports internes --
import type { AuditCategory, AuditPeriod } from '@/types/admin/audit.types'

/** Catégories proposées par le filtre, dans l'ordre d'affichage. */
export const AUDIT_CATEGORIES: readonly (AuditCategory | 'all')[] = [
  'all',
  'auth',
  'invitation',
  'user',
  'account',
  'access_request',
]

/** Périodes proposées par le filtre, de la plus courte à la plus longue. */
export const AUDIT_PERIODS: readonly AuditPeriod[] = ['1', '7', '30']

/** Période affichée à l'ouverture de la page. */
export const DEFAULT_AUDIT_PERIOD: AuditPeriod = '30'
