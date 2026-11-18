// -- Imports bibliothèques --
import { SYSTEM_ROLE_SLUGS, scopeOfSystemRole, type SystemRoleSlug } from '@jalon/shared'

/** Rôles d'espace offerts à l'accord de soi : les rôles système, seuls connus sans droit de gérer les rôles. */
export const SPACE_SELF_GRANT_ROLES: readonly SystemRoleSlug[] = SYSTEM_ROLE_SLUGS.filter(
  (slug: SystemRoleSlug): boolean => scopeOfSystemRole(slug) === 'space',
)

/** Rôle présélectionné : le plus restreint, pour n'ouvrir que ce qui est nécessaire. */
export const DEFAULT_SPACE_SELF_GRANT_ROLE: SystemRoleSlug = 'space-viewer'

/** Longueurs permises du motif d'une levée de restriction, les mêmes que côté serveur. */
export const REASON_MIN: number = 3
export const REASON_MAX: number = 500
