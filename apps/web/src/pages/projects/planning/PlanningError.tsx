// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { PlanningErrorProps } from '@/pages/projects/planning/planning.types'
import { planningErrorKey } from '@/utils/planningError.utils'

/** Message d'un refus de la planification, en clair et sur place. */
export const PlanningError = ({ error }: PlanningErrorProps): ReactElement => {
  const { t } = useTranslation('planning')

  return <InlineAlert tone="danger">{t(`errors.${planningErrorKey(error)}`)}</InlineAlert>
}
