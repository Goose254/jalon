// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import type { PermissionKey } from '@jalon/shared'

/** Page d'administration et la permission d'instance qui l'ouvre */
export type AdminRoute = {
  /** Chemin de la page */
  path: string
  /** Permission d'instance exigée */
  permission: PermissionKey
  /** Page affichée */
  element: ReactElement
}
