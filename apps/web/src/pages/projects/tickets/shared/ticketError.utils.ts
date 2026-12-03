// -- Imports internes --
import type { TicketErrorKey } from '@/pages/projects/tickets/shared/shared.types'
import { reasonOf, statusOf } from '@/services/api/error.utils'

const REASONS: readonly TicketErrorKey[] = [
  'stale',
  'transition_not_allowed',
  'invalid_parent',
  'epic_has_children',
  'required_field_missing',
  'attachment_limit',
  'link_exists',
  'version_archived',
  'sprint_closed',
  'epic_in_sprint',
  'sprints_disabled',
  'subtask_needs_parent',
  'subtask_has_children',
  'has_subtasks',
  'subtasks_not_done',
  'move_unmapped',
  'move_drops_values',
  'move_same_project',
  'move_subtask',
  'version_state',
  'bulk_too_large',
  'issue_archived',
  'not_done',
  'has_open_subtasks',
  'subtask_follows_parent',
  'not_archived',
]

/**
 * Clé du texte d'un refus : motif nommé d'un 409, sinon le statut (droits, ticket disparu, fichier trop
 * gros, valeur refusée), sinon échec générique.
 */
export const ticketErrorKey = (error: Error): TicketErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: TicketErrorKey | undefined = REASONS.find(
    (known: TicketErrorKey): boolean => known === reason,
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
  if (status === 413) {
    return 'tooLarge'
  }

  return status === 400 ? 'invalid' : 'generic'
}
