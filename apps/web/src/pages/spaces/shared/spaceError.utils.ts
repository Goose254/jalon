// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Motifs de refus connus de l'API des espaces et des pages. */
const REASONS: readonly string[] = [
  'key_taken',
  'space_archived',
  'page_has_children',
  'page_subtree_protected',
  'page_not_empty',
  'page_is_folder',
  'relation_exists',
  'page_restriction_lost',
  'page_restriction_unreadable',
  'restriction_empty',
  'restriction_lockout',
  'attachment_in_use',
  'page_attachment_limit',
  'page_stale',
  'content_flagged',
  'version_invalid',
  'last_admin',
  'already_granted',
  'inactive_user',
  'role_not_grantable',
]

/**
 * Clé du texte d'un refus : motif nommé d'un 409, sinon le statut (droits, élément disparu, valeur refusée),
 * sinon échec générique.
 */
export const spaceErrorKey = (error: unknown): string => {
  const reason: string | undefined = reasonOf(error)
  if (reason !== undefined && REASONS.includes(reason)) {
    return reason
  }
  const status: number | undefined = statusOf(error)
  if (status === 403) {
    return 'forbidden'
  }
  if (status === 404) {
    return 'notFound'
  }
  if (status === 413) {
    return 'tooLarge'
  }

  return status === 400 ? 'invalid' : 'generic'
}
