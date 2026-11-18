// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import type { PipelineBadgeProps } from '@/pages/projects/tickets/view/development/development.types'
import {
  knownPipelineStatus,
  pipelineTone,
} from '@/pages/projects/tickets/view/development/development.utils'

/** Dernier pipeline : sa pastille nomme l'état en toutes lettres et mène au pipeline sur GitLab quand l'adresse est connue. */
export const PipelineBadge = ({ pipeline }: PipelineBadgeProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const known = knownPipelineStatus(pipeline.status)

  return (
    <ExternalLink href={pipeline.webUrl}>
      <StatusBadge tone={pipelineTone(pipeline.status)}>
        {t('development.pipeline.label', {
          status: t(`development.pipeline.status.${known ?? 'unknown'}`),
        })}
      </StatusBadge>
    </ExternalLink>
  )
}
