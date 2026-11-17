// -- Imports bibliothèques --
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { BoardMoveVariables } from '@/hooks/planning/types'
import { useMoveMutations } from '@/hooks/planning/useMoveMutations'
import { requestFocus } from '@/pages/projects/planning/focusRequest'
import type { BoardColumn } from '@/types/planning/board.types'
import { planningErrorKey, type PlanningErrorKey } from '@/utils/planningError.utils'

/** Refus que le tableau explique en propre ; les autres tombent sur le texte générique. */
const BOARD_REFUSALS: readonly PlanningErrorKey[] = [
  'forbidden',
  'notFound',
  'stale',
  'transition_not_allowed',
  'invalid',
  'sprint_closed',
]

/**
 * Déplacements du tableau : lance la requête, dit en clair pourquoi un refus a remis la carte à sa place et
 * rend le focus à la carte déplacée quand le geste vient du clavier ou d'un menu.
 */
export const useBoardActions = (
  projectId: string,
  columns: readonly BoardColumn[],
): {
  notice: string | null
  dismiss: () => void
  move: (variables: BoardMoveVariables, refocus: boolean) => void
  pendingId: string | null
} => {
  const { t } = useTranslation('planning')
  const [notice, setNotice] = useState<string | null>(null)
  const { board } = useMoveMutations(projectId, {
    onBoardError: (error: Error, variables: BoardMoveVariables): void => {
      const key: PlanningErrorKey = planningErrorKey(error)
      const status: string =
        columns.find((column: BoardColumn): boolean => column.status.id === variables.statusId)
          ?.status.name ?? ''
      setNotice(
        t(
          `board.refused.${BOARD_REFUSALS.includes(key) ? key : 'generic'}` as 'board.refused.generic',
          { key: variables.issue.key, status },
        ),
      )
    },
  })
  const { mutate } = board

  const move = useCallback(
    (variables: BoardMoveVariables, refocus: boolean): void => {
      setNotice(null)
      mutate(variables)
      if (refocus) {
        requestFocus(variables.issue.id)
      }
    },
    [mutate],
  )

  return {
    notice,
    dismiss: (): void => setNotice(null),
    move,
    pendingId: board.isPending ? board.variables.issue.id : null,
  }
}
