// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import classes from '@/pages/guest/Guest.module.css'
import type { GuestMissingProps } from '@/pages/guest/types'
import { ROUTES } from '@/router/constants'

/** Élément illisible : retiré ou expiré (un 404, sans plus de détail), ou panne, avec la possibilité de réessayer. */
export const GuestMissing = ({ missing, onRetry }: GuestMissingProps): ReactElement => {
  const { t } = useTranslation('guests')

  if (!missing) {
    return (
      <Box className={classes['stack']}>
        <InlineAlert tone="danger">{t('space.failed')}</InlineAlert>
        <DefaultButton onClick={onRetry}>{t('space.retry')}</DefaultButton>
      </Box>
    )
  }

  return (
    <EmptyState
      title={t('space.missingTitle')}
      description={t('space.missingText')}
      actions={
        <Link
          to={ROUTES.guestHome}
          className={classes['link']}
        >
          {t('space.back')}
        </Link>
      }
    />
  )
}
