// -- Imports bibliothèques --
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { useSprintChoicesQuery, useVersionsQuery } from '@/hooks/releases/useReleaseQueries'
import type {
  PlanningChoices,
  PlanningChoicesInput,
} from '@/pages/projects/tickets/shared/planning.types'
import { planningChoices } from '@/pages/projects/tickets/shared/planningChoices.utils'

/** Les versions et les sprints qu'un ticket peut recevoir, lus à la demande de l'écran qui les propose. */
export const usePlanningChoices = (input: PlanningChoicesInput): PlanningChoices => {
  const { t } = useTranslation('tickets')
  const versions = useVersionsQuery(input.project.id)
  const wantsSprints: boolean = input.project.sprintsEnabled && input.canSprint && !input.isEpic
  const sprints = useSprintChoicesQuery(input.project.id, wantsSprints)

  return planningChoices(t, input, versions.data ?? [], sprints.data ?? [])
}
