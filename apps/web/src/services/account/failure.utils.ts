// -- Imports internes --
import { ApiClientError } from '@/services/api/client'
import type { AccountFailureKind } from '@/types/account/security.types'

/** Ramène une erreur de l'API à la nature d'échec que l'interface distingue ; un 403 est un mot de passe actuel refusé, un 428 une authentification récente à refaire. */
export const classifyAccountFailure = (error: unknown): AccountFailureKind => {
  if (!(error instanceof ApiClientError)) {
    return 'unknown'
  }
  switch (error.status) {
    case 400:
      return 'rejected'
    case 401:
      return 'unauthorized'
    case 403:
      return 'wrongPassword'
    case 404:
      return 'notFound'
    case 409:
      return 'conflict'
    case 428:
      return 'reauthRequired'
    case 429:
      return 'throttled'
    default:
      return 'unknown'
  }
}
