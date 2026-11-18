// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { SpaceFailureProps } from '@/pages/spaces/shared/spaces.shared.types'
import { statusOf } from '@/services/api/error.utils'

/** Échec d'un chargement : « accès refusé » sur un 403, sinon un message et de quoi réessayer. */
export const SpaceFailure = ({ error, onRetry }: SpaceFailureProps): ReactElement => {
  const { t } = useTranslation('spaces')

  if (statusOf(error) === 403) {
    return (
      <EmptyState
        title={t('failure.forbidden.title')}
        description={t('failure.forbidden.text')}
      />
    )
  }

  return (
    <Box className={classes['failure']}>
      <InlineAlert tone="danger">
        <strong>{t('failure.title')}</strong> {t('failure.text')}
      </InlineAlert>
      <SecondaryButton onClick={onRetry}>{t('failure.retry')}</SecondaryButton>
    </Box>
  )
}
