// -- Imports internes --
import type { MemberErrorKey } from '@/pages/projects/members/members.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

const REASONS: readonly MemberErrorKey[] = ['last_admin', 'inactive_user', 'already_member']

/**
 * Clé du texte d'un refus : motif nommé d'un 409, droits insuffisants (403, accorder plus que l'on ne
 * détient), accès disparu (404), sinon échec générique.
 */
export const memberErrorKey = (error: Error): MemberErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: MemberErrorKey | undefined = REASONS.find(
    (known: MemberErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)

  return status === 403 ? 'forbidden' : status === 404 ? 'notFound' : 'generic'
}
