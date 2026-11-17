// -- Imports bibliothèques --
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { PlanVariables, RankVariables } from '@/hooks/planning/types'
import { useMoveMutations } from '@/hooks/planning/useMoveMutations'
import type { RowAction } from '@/pages/projects/backlog/backlog.types'
import { rankMove } from '@/pages/projects/backlog/backlog.utils'
import { requestFocus } from '@/pages/projects/planning/focusRequest'
import { groupKey } from '@/services/planning/backlog.service'
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import { planningErrorKey, type PlanningErrorKey } from '@/utils/planningError.utils'

/** Refus que le backlog explique en propre ; les autres tombent sur le texte générique. */
const BACKLOG_REFUSALS: readonly PlanningErrorKey[] = [
  'forbidden',
  'notFound',
  'stale',
  'sprint_closed',
  'sprints_disabled',
  'epic_in_sprint',
]

/**
 * Gestes du backlog : classer par les boutons d'une ligne, déplacer une ligne vers un groupe par son menu, et
 * ceux du glisser. Dit en clair pourquoi un refus a remis la ligne, et rend le focus au contrôle utilisé.
 */
export const useBacklogActions = (
  projectId: string,
  groups: readonly BacklogGroup[],
  canRank: boolean,
): {
  notice: string | null
  dismiss: () => void
  rank: (issue: PlanningIssue, action: RowAction) => void
  moveTo: (issue: PlanningIssue, key: string) => void
  rankTo: (variables: RankVariables) => void
  planTo: (variables: PlanVariables) => void
  pendingId: string | null
} => {
  const { t } = useTranslation('planning')
  const [notice, setNotice] = useState<string | null>(null)
  const fail = (issue: PlanningIssue, error: Error): void => {
    const key: PlanningErrorKey = planningErrorKey(error)
    setNotice(
      t(
        `backlog.refused.${BACKLOG_REFUSALS.includes(key) ? key : 'generic'}` as 'backlog.refused.generic',
        { key: issue.key },
      ),
    )
  }
  const moves = useMoveMutations(projectId, {
    onRankError: (error: Error, variables: RankVariables): void => fail(variables.issue, error),
    onPlanError: (error: Error, variables: PlanVariables): void => fail(variables.issue, error),
  })
  const { mutate: rankMutate } = moves.rank
  const { mutate: planMutate } = moves.plan

  const rankTo = useCallback(
    (variables: RankVariables): void => {
      setNotice(null)
      rankMutate(variables)
    },
    [rankMutate],
  )
  const planTo = useCallback(
    (variables: PlanVariables): void => {
      setNotice(null)
      planMutate(variables)
    },
    [planMutate],
  )

  const rank = useCallback(
    (issue: PlanningIssue, action: RowAction): void => {
      const group: BacklogGroup | undefined = groups.find((candidate: BacklogGroup): boolean =>
        candidate.issues.some((row: PlanningIssue): boolean => row.id === issue.id),
      )
      const move =
        group === undefined
          ? null
          : rankMove(
              group.issues.map((row: PlanningIssue): string => row.id),
              issue.id,
              action,
              group.nextCursor !== null,
            )
      if (group === undefined || move === null) {
        return
      }
      rankTo({ issue, groupId: group.id, index: move.index, placement: move.placement })
      requestFocus(issue.id, action)
    },
    [groups, rankTo],
  )

  const moveTo = useCallback(
    (issue: PlanningIssue, key: string): void => {
      const from: BacklogGroup | undefined = groups.find((candidate: BacklogGroup): boolean =>
        candidate.issues.some((row: PlanningIssue): boolean => row.id === issue.id),
      )
      const to: BacklogGroup | undefined = groups.find(
        (candidate: BacklogGroup): boolean => groupKey(candidate) === key,
      )
      if (from === undefined || to === undefined) {
        return
      }
      planTo({
        issue,
        fromGroupId: from.id,
        toGroupId: to.id,
        index: to.issues.length,
        placement: canRank ? { at: 'bottom' } : null,
      })
      requestFocus(issue.id)
    },
    [groups, canRank, planTo],
  )

  const pendingId: string | null = moves.rank.isPending
    ? moves.rank.variables.issue.id
    : moves.plan.isPending
      ? moves.plan.variables.issue.id
      : null

  return {
    notice,
    dismiss: (): void => setNotice(null),
    rank,
    moveTo,
    rankTo,
    planTo,
    pendingId,
  }
}
