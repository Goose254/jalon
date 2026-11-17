// -- Imports bibliothèques --
import { SYSTEM_ROLE_SLUGS, scopeOfSystemRole, type SystemRoleSlug } from '@jalon/shared'

/** Rôles de projet offerts à l'accord de soi : les rôles système, seuls connus sans droit de gérer les rôles. */
export const SELF_GRANT_ROLES: readonly SystemRoleSlug[] = SYSTEM_ROLE_SLUGS.filter(
  (slug: SystemRoleSlug): boolean => scopeOfSystemRole(slug) === 'project',
)

/** Rôle présélectionné : le plus restreint, pour n'ouvrir que ce qui est nécessaire. */
export const DEFAULT_SELF_GRANT_ROLE: SystemRoleSlug = 'project-viewer'
