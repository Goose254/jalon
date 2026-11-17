// -- Imports bibliothèques --
import type { PermissionKey, RoleScope } from '@jalon/shared'

/** Ce que l'appelant détient : clés d'instance et clés par projet, issues de ses accords directs et de ses groupes. */
export type Snapshot = {
  /** Identifiants des rôles d'instance tenus, pour dériver l'indicateur d'administrateur. */
  instanceRoles: ReadonlySet<string>
  instance: ReadonlySet<PermissionKey>
  /** Clés par identifiant de projet. */
  projects: ReadonlyMap<string, ReadonlySet<PermissionKey>>
}

/** Ressource à laquelle une clé de projet s'applique. */
export type ProjectResource = { projectId: string }

/**
 * Verdict d'un contrôle : `hidden` quand le projet est illisible ou inconnu (le même 404 dans les deux cas),
 * `forbidden` quand l'appelant lit la ressource mais n'a pas la clé.
 */
export type Decision = 'allow' | 'forbidden' | 'hidden'

/** Accord lu en base, avec le rôle qu'il porte, avant toute validation. */
export type GrantRow = {
  roleSlug: string
  roleScope: RoleScope
  isSystem: boolean
  roleKeys: string[]
  scopeType: RoleScope
  scopeId: string | null
}

export const EMPTY_SNAPSHOT: Snapshot = {
  instanceRoles: new Set(),
  instance: new Set(),
  projects: new Map(),
}
