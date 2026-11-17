// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Valeur renvoyée par usePermissions */
export type UsePermissionsReturnValue = {
  /** Détermine si la personne connectée détient la permission à l'échelle de l'instance */
  hasInstancePermission: (key: PermissionKey) => boolean
}
