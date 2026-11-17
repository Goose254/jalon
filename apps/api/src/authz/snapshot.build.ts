// -- Imports bibliothèques --
import {
  checkRoleKeys,
  isSystemRoleSlug,
  keysOfSystemRole,
  scopeOfSystemRole,
  type PermissionKey,
} from '@jalon/shared'

// -- Imports internes --
import type { GrantRow, Snapshot } from './authz.types.js'

/**
 * Clés effectives d'un accord, ou `null` quand il ne vaut rien. Un rôle système tire ses clés du code (la
 * ligne en base n'est jamais crue) ; un rôle inconnu du code, un accord dont la portée n'est pas celle du rôle
 * ou un accord de projet sans projet est écarté. Un rôle personnalisé perd les clés inconnues ou hors portée.
 */
const keysOf = (row: GrantRow, drop: (reason: string) => void): readonly PermissionKey[] | null => {
  if (
    row.scopeType !== row.roleScope ||
    (row.scopeType === 'instance') !== (row.scopeId === null)
  ) {
    drop(`accord incohérent pour le rôle ${row.roleSlug}`)
    return null
  }
  if (row.isSystem) {
    if (!isSystemRoleSlug(row.roleSlug) || scopeOfSystemRole(row.roleSlug) !== row.roleScope) {
      drop(`rôle système inconnu : ${row.roleSlug}`)
      return null
    }

    return keysOfSystemRole(row.roleSlug)
  }
  const { valid, rejected } = checkRoleKeys(row.roleScope, row.roleKeys)
  if (rejected.length > 0) {
    drop(`clés écartées du rôle ${row.roleSlug} : ${rejected.map(String).join(', ')}`)
  }

  return valid
}

/** Construit le jeu de clés de l'appelant à partir de ses accords ; `drop` reçoit chaque anomalie écartée. */
export const buildSnapshot = (
  rows: readonly GrantRow[],
  drop: (reason: string) => void,
): Snapshot => {
  const instanceRoles = new Set<string>()
  const instance = new Set<PermissionKey>()
  const projects = new Map<string, Set<PermissionKey>>()
  const spaces = new Map<string, Set<PermissionKey>>()

  for (const row of rows) {
    const keys = keysOf(row, drop)
    if (keys === null) {
      continue
    }
    if (row.scopeType === 'instance') {
      instanceRoles.add(row.roleSlug)
      keys.forEach((key) => instance.add(key))
    } else if (row.scopeId !== null) {
      const byScope = row.scopeType === 'project' ? projects : spaces
      const held = byScope.get(row.scopeId) ?? new Set<PermissionKey>()
      keys.forEach((key) => held.add(key))
      byScope.set(row.scopeId, held)
    }
  }

  return { instanceRoles, instance, projects, spaces }
}
