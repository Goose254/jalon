// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import classes from '@/pages/projects/shared/Projects.module.css'
import type { ProjectFailureProps } from '@/pages/projects/shared/shared.types'
import { statusOf } from '@/services/api/error.utils'

/** Échec d'un chargement : « accès refusé » sur un 403, sinon un message et de quoi réessayer. */
export const ProjectFailure = ({ error, onRetry }: ProjectFailureProps): ReactElement => {
  const { t } = useTranslation('projects')

  if (statusOf(error) === 403) {
    return (
      <EmptyState
        title={t('common.forbidden.title')}
        description={t('common.forbidden.text')}
      />
    )
  }

  return (
    <Box className={classes['failure']}>
      <InlineAlert tone="danger">
        <strong>{t('common.error.title')}</strong> {t('common.error.text')}
      </InlineAlert>
      <SecondaryButton onClick={onRetry}>{t('common.retry')}</SecondaryButton>
    </Box>
  )
}
