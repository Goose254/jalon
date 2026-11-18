// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { WebhookStateCellProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import { formatDateTime } from '@/utils/date.utils'

/** État d'un webhook : actif, désactivé à la main, ou désactivé automatiquement avec son motif en clair et la date. */
export const WebhookStateCell = ({ webhook }: WebhookStateCellProps): ReactElement => {
  const { t } = useTranslation('integrations')

  if (webhook.enabled) {
    return <StatusBadge tone="ok">{t('webhooks.state.enabled')}</StatusBadge>
  }
  if (webhook.disabledReason === null) {
    return <StatusBadge tone="neutral">{t('webhooks.state.disabled')}</StatusBadge>
  }

  return (
    <Box className={classes['state']}>
      <StatusBadge tone="danger">{t('webhooks.state.disabledAuto')}</StatusBadge>
      <span className={classes['sub']}>{t(`webhooks.reason.${webhook.disabledReason}`)}</span>
      {webhook.disabledAt !== null && (
        <span className={classes['sub']}>
          {t('webhooks.state.since', { date: formatDateTime(webhook.disabledAt) })}
        </span>
      )}
    </Box>
  )
}
