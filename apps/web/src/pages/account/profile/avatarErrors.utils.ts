// -- Imports internes --
import { ApiClientError } from '@/services/api/client'

/** Motifs de refus d'une image que le serveur nomme ; chacun a son texte. */
const REASONS = [
  'unsupported_type',
  'malformed',
  'animated',
  'metadata',
  'trailing_data',
  'dimensions',
  'not_square',
] as const

/** Clé de texte d'un échec d'envoi d'image */
export type AvatarFailureKey = (typeof REASONS)[number] | 'tooLarge' | 'unknown'

/** Clé de texte d'un échec d'envoi d'image : le motif nommé par le serveur, `tooLarge` pour un 413, sinon `unknown`. */
export const avatarFailureKey = (error: Error | null): AvatarFailureKey => {
  if (!(error instanceof ApiClientError)) {
    return 'unknown'
  }
  if (error.status === 413) {
    return 'tooLarge'
  }
  const payload: unknown = error.payload
  const reason: unknown =
    typeof payload === 'object' && payload !== null && 'reason' in payload
      ? payload.reason
      : undefined

  return REASONS.find((known: string): boolean => known === reason) ?? 'unknown'
}
