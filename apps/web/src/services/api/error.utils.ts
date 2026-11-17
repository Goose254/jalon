// -- Imports internes --
import { ApiClientError } from '@/services/api/client'

/** Statut HTTP d'une erreur de l'API ; undefined pour toute autre erreur. */
export const statusOf = (error: unknown): number | undefined =>
  error instanceof ApiClientError ? error.status : undefined

/** Motif d'un refus 409 (`last_admin`, `key_taken`, ...) ; undefined sans motif lisible. */
export const reasonOf = (error: unknown): string | undefined => {
  if (!(error instanceof ApiClientError)) {
    return undefined
  }
  const payload: unknown = error.payload

  return typeof payload === 'object' &&
    payload !== null &&
    'reason' in payload &&
    typeof payload.reason === 'string'
    ? payload.reason
    : undefined
}
