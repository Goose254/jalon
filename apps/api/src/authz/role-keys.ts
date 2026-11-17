// -- Imports bibliothèques --
import { checkRoleKeys, isSystemRoleSlug, keysOfSystemRole } from '@jalon/shared'
import type { PermissionKey, RoleScope } from '@jalon/shared'

/** Un rôle tel que le lisent les contrôles : un rôle système tire ses clés du code, un rôle personnalisé de la base. */
export type RoleKeySource = {
  slug: string
  scope: RoleScope
  isSystem: boolean
  keys: readonly string[]
}

/** Clés effectives du rôle : celles du code pour un rôle système, les clés valides de la base sinon. */
export const keysOfRole = (role: RoleKeySource): PermissionKey[] =>
  role.isSystem && isSystemRoleSlug(role.slug)
    ? [...keysOfSystemRole(role.slug)]
    : checkRoleKeys(role.scope, role.keys).valid

/** Clés de `needed` absentes de `held`. */
export const missingKeys = (
  held: ReadonlySet<PermissionKey>,
  needed: readonly PermissionKey[],
): PermissionKey[] => needed.filter((key) => !held.has(key))
