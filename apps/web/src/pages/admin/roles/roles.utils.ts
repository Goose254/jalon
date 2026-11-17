// -- Imports internes --
import type { KeyDiff } from '@/pages/admin/roles/roles.types'
import type { PermissionArea, PermissionEntry, RoleScope } from '@/types/admin/authz.types'

/** Domaines du catalogue réduits aux clés valides pour la portée ; un domaine sans clé disparaît. */
export const areasForScope = (
  areas: readonly PermissionArea[],
  scope: RoleScope,
): PermissionArea[] =>
  areas
    .map((area: PermissionArea): PermissionArea => ({
      area: area.area,
      keys: area.keys.filter((entry: PermissionEntry): boolean => entry.scopes.includes(scope)),
    }))
    .filter((area: PermissionArea): boolean => area.keys.length > 0)

/** Clés ajoutées et retirées entre l'état enregistré et le brouillon, dans l'ordre du catalogue. */
export const diffKeys = (
  saved: readonly string[],
  draft: ReadonlySet<string>,
  order: readonly string[],
): KeyDiff => {
  const rank = (key: string): number => {
    const index: number = order.indexOf(key)

    return index === -1 ? order.length : index
  }
  const byOrder = (a: string, b: string): number => rank(a) - rank(b) || a.localeCompare(b)

  return {
    added: [...draft].filter((key: string): boolean => !saved.includes(key)).sort(byOrder),
    removed: saved.filter((key: string): boolean => !draft.has(key)).sort(byOrder),
  }
}

/** Nombre de clés d'un domaine présentes dans la sélection. */
export const countSelected = (area: PermissionArea, selected: ReadonlySet<string>): number =>
  area.keys.filter((entry: PermissionEntry): boolean => selected.has(entry.key)).length
