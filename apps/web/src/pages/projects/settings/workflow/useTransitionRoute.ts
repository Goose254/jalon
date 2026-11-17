// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { IssueStatus, Transition } from '@/types/workflow/workflow.types'

/** Écrit un passage en toutes lettres : « De À faire vers En cours », ou « Depuis n'importe quel statut vers Terminé ». */
export const useTransitionRoute = (
  statuses: readonly IssueStatus[],
): ((transition: Transition) => string) => {
  const { t } = useTranslation('projectSettings')
  const nameOf = (id: string | null): string =>
    statuses.find((status: IssueStatus): boolean => status.id === id)?.name ?? ''

  return (transition: Transition): string =>
    transition.fromStatusId === null
      ? t('workflow.transitions.routeAny', { to: nameOf(transition.toStatusId) })
      : t('workflow.transitions.route', {
          from: nameOf(transition.fromStatusId),
          to: nameOf(transition.toStatusId),
        })
}
