// -- Imports bibliothèques --
import { isSystemRoleSlug, type SystemRoleSlug } from '@jalon/shared'

// -- Imports internes --
import i18n from '@/i18n'

/** Clé de traduction du nom de chaque rôle système. */
const SYSTEM_ROLE_KEYS: Record<SystemRoleSlug, `roles.system.${SystemRoleSlug}`> = {
  'instance-admin': 'roles.system.instance-admin',
  'project-creator': 'roles.system.project-creator',
  'project-viewer': 'roles.system.project-viewer',
  'project-member': 'roles.system.project-member',
  'project-lead': 'roles.system.project-lead',
  'project-admin': 'roles.system.project-admin',
  'space-creator': 'roles.system.space-creator',
  'space-viewer': 'roles.system.space-viewer',
  'space-member': 'roles.system.space-member',
  'space-admin': 'roles.system.space-admin',
}

/** Forme minimale d'un rôle reçu de l'API. */
export type RoleLabelSource = {
  slug: string
  name: string
  isSystem: boolean
}

/** Nom français d'un rôle : celui de l'interface pour un rôle système, le nom saisi pour un rôle personnalisé. */
export const roleLabel = (role: RoleLabelSource): string =>
  role.isSystem && isSystemRoleSlug(role.slug) ? i18n.t(SYSTEM_ROLE_KEYS[role.slug]) : role.name
