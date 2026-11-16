// -- Imports internes --
import { ApiClientError } from '@/services/api/client'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Ramène une erreur de l'API à la nature d'échec que l'interface distingue ; hors API ou statut inattendu, `unknown`. */
export const classifyFailure = (error: unknown): AuthFailureKind => {
  if (!(error instanceof ApiClientError)) {
    return 'unknown'
  }
  if (error.status === 401) {
    return 'unauthorized'
  }
  if (error.status === 400) {
    return 'rejected'
  }
  if (error.status === 404) {
    return 'notFound'
  }
  if (error.status === 409) {
    return 'conflict'
  }
  if (error.status === 429) {
    return 'throttled'
  }

  return 'unknown'
}

/** Motif porté par la 401 d'un second facteur dont l'état en attente a expiré. */
const PENDING_EXPIRED_REASON: string = 'pending_expired'

/** Dit si l'erreur est la 401 d'un état en attente expiré, par opposition à un facteur refusé. */
export const isPendingExpired = (error: unknown): boolean => {
  if (!(error instanceof ApiClientError) || error.status !== 401) {
    return false
  }
  const payload: unknown = error.payload

  return (
    typeof payload === 'object' &&
    payload !== null &&
    'reason' in payload &&
    payload.reason === PENDING_EXPIRED_REASON
  )
}
