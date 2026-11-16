// -- Imports internes --
import type { FailureMessages } from '@/pages/auth/types'
import type { AuthFailureKind } from '@/types/auth/failure.types'

/** Choisit le texte d'un échec : refus du serveur, trop de tentatives, ou tout autre cas. */
export const pickFailureMessage = (
  failure: AuthFailureKind | null,
  messages: FailureMessages,
): string | null => {
  if (failure === null) {
    return null
  }
  if (failure === 'throttled') {
    return messages.throttled
  }

  return failure === 'unauthorized' || failure === 'rejected' ? messages.refused : messages.other
}
