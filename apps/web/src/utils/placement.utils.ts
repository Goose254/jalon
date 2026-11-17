// -- Imports internes --
import type { RankPlacement } from '@/types/planning/planning.types'

/** Champs du corps d'une requête pour une place : exactement un des trois. */
export const placementBody = (
  placement: RankPlacement,
): { before: string } | { after: string } | { at: 'top' | 'bottom' } => {
  if ('before' in placement) {
    return { before: placement.before }
  }
  if ('after' in placement) {
    return { after: placement.after }
  }

  return { at: placement.at }
}
