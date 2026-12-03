// -- Imports internes --
import { reasonOf, statusOf } from '@/services/api/error.utils'

/** Motifs de refus que l'écran de planification sait expliquer. */
export const PLANNING_REASONS = [
  'stale',
  'transition_not_allowed',
  'name_taken',
  'sprints_disabled',
  'sprints_in_use',
  'sprint_closed',
  'sprint_not_planned',
  'sprint_not_active',
  'sprint_not_closed',
  'sprint_already_active',
  'invalid_destination',
  'epic_in_sprint',
  'wip_limit_reached',
] as const

export type PlanningErrorKey =
  (typeof PLANNING_REASONS)[number] | 'forbidden' | 'notFound' | 'invalid' | 'generic'

/**
 * Clé du texte d'un refus : motif nommé d'un 409, sinon le statut (droit retiré, élément disparu, valeur
 * refusée), sinon échec générique.
 */
export const planningErrorKey = (error: Error): PlanningErrorKey => {
  const reason: string | undefined = reasonOf(error)
  const named: PlanningErrorKey | undefined = PLANNING_REASONS.find(
    (known: PlanningErrorKey): boolean => known === reason,
  )
  if (named !== undefined) {
    return named
  }
  const status: number | undefined = statusOf(error)

  return status === 403
    ? 'forbidden'
    : status === 404
      ? 'notFound'
      : status === 400
        ? 'invalid'
        : 'generic'
}
