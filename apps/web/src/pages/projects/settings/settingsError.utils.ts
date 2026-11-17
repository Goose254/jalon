// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Clé du texte d'une action refusée sur les réglages : motif nommé, droits retirés, projet disparu ou échec. */
export const settingsErrorKey = (
  error: Error,
): 'inactive_user' | 'forbidden' | 'notFound' | 'generic' => {
  if (reasonOf(error) === 'inactive_user') {
    return 'inactive_user'
  }
  const status: number | undefined = statusOf(error)

  return status === 403 ? 'forbidden' : status === 404 ? 'notFound' : 'generic'
}
