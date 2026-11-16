// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import classes from '@/pages/admin/shared/Admin.module.css'
import { isForbidden } from '@/pages/admin/shared/adminError.utils'
import type { AdminFailureProps } from '@/pages/admin/shared/shared.types'

/** Échec d'un chargement : « accès refusé » si les droits ont été retirés, sinon un message et de quoi réessayer. */
export const AdminFailure = ({ error, onRetry }: AdminFailureProps): ReactElement => {
  const { t } = useTranslation('admin')

  if (isForbidden(error)) {
    return (
      <EmptyState
        title={t('common.error.forbiddenTitle')}
        description={t('common.error.forbiddenText')}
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
