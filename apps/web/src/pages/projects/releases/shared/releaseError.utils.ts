// -- Imports internes --
import type { ReleaseErrorKey } from '@/pages/projects/releases/shared/shared.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

const REASONS: readonly ReleaseErrorKey[] = [
  'name_taken',
  'version_in_use',
  'unfinished_tickets',
  'version_archived',
  'version_state',
]

/**
 * Clé du texte d'un refus : motif nommé d'un 409, sinon le statut (droit retiré en cours de route, version
 * disparue, valeur refusée), sinon échec générique.
 */
export const releaseErrorKey = (error: Error): ReleaseErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: ReleaseErrorKey | undefined = REASONS.find(
    (known: ReleaseErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)
  if (status === 403) {
    return 'forbidden'
  }
  if (status === 404) {
    return 'notFound'
  }

  return status === 400 ? 'invalid' : 'generic'
}
