// -- Imports internes --
import { ApiClientError } from '@/services/api/client'

/** Motifs de refus 409 que l'API nomme dans `reason`. */
export const CONFLICT_REASONS = [
  'last_admin',
  'role_in_use',
  'system_role',
  'inactive_user',
  'already_granted',
  'already_member',
  'key_taken',
  'name_taken',
] as const

export type ConflictReasonCode = (typeof CONFLICT_REASONS)[number]

/** Motif nommé d'un refus 409 ; undefined pour toute autre erreur ou un motif inconnu. */
export const conflictReasonOf = (error: unknown): ConflictReasonCode | undefined => {
  if (!(error instanceof ApiClientError) || error.status !== 409) {
    return undefined
  }
  const payload: unknown = error.payload
  const reason: unknown =
    typeof payload === 'object' && payload !== null && 'reason' in payload
      ? payload.reason
      : undefined

  return CONFLICT_REASONS.find((known: ConflictReasonCode): boolean => known === reason)
}
