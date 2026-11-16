// -- Imports internes --
import type { AuditFilters } from '@/types/admin/audit.types'
import type { UserFilters } from '@/types/admin/users.types'

/** Clés de cache de l'administration : toutes sous `admin`, pour invalider d'un seul geste. */
export const ADMIN_KEYS = {
  all: ['admin'] as const,
  users: (filters: UserFilters): readonly unknown[] => ['admin', 'users', 'list', filters],
  user: (id: string): readonly unknown[] => ['admin', 'users', 'detail', id],
  requests: ['admin', 'access-requests'] as const,
  audit: (filters: AuditFilters): readonly unknown[] => ['admin', 'audit', filters],
}
