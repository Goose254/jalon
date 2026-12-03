// -- Imports bibliothèques --
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { BoardMoveVariables, SubtasksConfirm } from '@/hooks/planning/types'
import { useMoveMutations } from '@/hooks/planning/useMoveMutations'
import { requestFocus } from '@/pages/projects/planning/focusRequest'
import { parseSubtasksRefusal } from '@/schemas/issues/actions.schemas'
import { ApiClientError } from '@/services/api/client'
import { reasonOf } from '@/services/api/error.utils'
import type { SubtasksRefusal } from '@/types/issues/actions.types'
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
  'wip_limit_reached',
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
  /** Avertissement non bloquant : la carte est entrée dans une colonne dont la limite d'en-cours est dépassée */
  warning: string | null
  /** Le déplacement refusé tant que des sous-tâches sont ouvertes, en attente de la confirmation de la personne */
  confirm: SubtasksConfirm | null
  dismissConfirm: () => void
  dismiss: () => void
  move: (variables: BoardMoveVariables, refocus: boolean) => void
  pendingId: string | null
} => {
  const { t } = useTranslation('planning')
  const [notice, setNotice] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<SubtasksConfirm | null>(null)
  const { board } = useMoveMutations(projectId, {
    onBoardError: (error: Error, variables: BoardMoveVariables): void => {
      // Des sous-tâches ouvertes : la personne est invitée à confirmer, plutôt que de voir un refus.
      const refusal: SubtasksRefusal | null =
        reasonOf(error) === 'subtasks_not_done' && error instanceof ApiClientError
          ? parseSubtasksRefusal(error.payload)
          : null
      if (refusal !== null) {
        setConfirm({ refusal, variables })

        return
      }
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
      setWarning(null)
      // Entrer dans une colonne pleine est permis quand la limite n'est que signalée : on le dit, sans bloquer.
      const target: BoardColumn | undefined = columns.find(
        (column: BoardColumn): boolean => column.status.id === variables.statusId,
      )
      if (
        target !== undefined &&
        target.status.wipLimit !== null &&
        variables.issue.status.id !== variables.statusId &&
        target.wipCount >= target.status.wipLimit
      ) {
        setWarning(
          t('board.wip.exceeded', {
            status: target.status.name,
            current: target.wipCount + 1,
            limit: target.status.wipLimit,
          }),
        )
      }
      mutate(variables)
      if (refocus) {
        requestFocus(variables.issue.id)
      }
    },
    [mutate, columns, t],
  )

  return {
    notice,
    warning,
    confirm,
    dismissConfirm: (): void => setConfirm(null),
    dismiss: (): void => {
      setNotice(null)
      setWarning(null)
    },
    move,
    pendingId: board.isPending ? board.variables.issue.id : null,
  }
}
