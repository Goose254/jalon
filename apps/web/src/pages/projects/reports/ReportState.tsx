// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportStateProps } from '@/pages/projects/reports/reports.types'

/** Ce qu'un rapport montre tant qu'il n'a pas de données : chargement discret, ou échec avec une relance. */
export const ReportState = ({
  loading,
  failed,
  onRetry,
}: ReportStateProps): ReactElement | null => {
  const { t } = useTranslation('overview')

  if (failed) {
    return (
      <Box className={classes['stack']}>
        <InlineAlert tone="danger">{t('reports.failed')}</InlineAlert>
        <Box>
          <SecondaryButton onClick={onRetry}>{t('reports.retry')}</SecondaryButton>
        </Box>
      </Box>
    )
  }
  if (loading) {
    return (
      <LoadingState
        variant="section"
        label={t('reports.loading')}
      />
    )
  }

  return null
}
