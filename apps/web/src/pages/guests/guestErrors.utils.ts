// -- Imports internes --
import type { ScopeErrorKey, ShareErrorKey } from '@/pages/guests/types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

const SHARE_REASONS: readonly ShareErrorKey[] = [
  'guests_disabled',
  'guest_unknown',
  'guest_inactive',
  'guest_share_limit',
  'page_restricted',
  'page_not_shareable',
]

const SCOPE_REASONS: readonly ScopeErrorKey[] = [
  'guests_disabled',
  'guest_email_refused',
  'guest_limit',
]

/** Texte d'un refus de partage : motif nommé, date refusée (400), droit retiré (403), sinon échec générique. */
export const shareErrorKey = (error: unknown): ShareErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: ShareErrorKey | undefined = SHARE_REASONS.find(
    (known: ShareErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)

  return status === 400 ? 'invalidExpiry' : status === 403 ? 'forbidden' : 'generic'
}

/** Texte d'un refus sur les invités d'un projet ou d'un espace. */
export const scopeErrorKey = (error: unknown): ScopeErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: ScopeErrorKey | undefined = SCOPE_REASONS.find(
    (known: ScopeErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }

  return statusOf(error) === 403 ? 'forbidden' : 'generic'
}
