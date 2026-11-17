// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

/** Propriétés de la page d'échec de session */
export type SessionFailureProps = {
  /** Appelé pour relancer la demande de session */
  onRetry: () => void
}

/** Propriétés de la garde par permission d'instance */
export type RequirePermissionProps = {
  /** Permission d'instance exigée pour voir les pages enfants */
  permission: PermissionKey
}
