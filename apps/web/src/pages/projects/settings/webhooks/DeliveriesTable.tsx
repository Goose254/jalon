// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import { useEventLabel } from '@/pages/projects/settings/webhooks/useEventLabel'
import type { DeliveriesTableProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import {
  classifyDeliveryError,
  type DeliveryErrorKind,
} from '@/pages/projects/settings/webhooks/webhooks.utils'
import type { WebhookDelivery } from '@/types/integrations/webhooks.types'
import { formatDateTime } from '@/utils/date.utils'

const STATE_TONE: Record<WebhookDelivery['state'], StatusTone> = {
  pending: 'info',
  processing: 'info',
  done: 'ok',
  dead: 'danger',
  skipped: 'neutral',
}

/** Livraisons : événement et date, état avec la cause en clair ou le prochain essai, essais, réponse et rejeu. */
export const DeliveriesTable = ({
  deliveries,
  replaying,
  onReplay,
}: DeliveriesTableProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const eventLabel = useEventLabel()

  const errorText = (error: string | null): string | null => {
    const kind: DeliveryErrorKind = classifyDeliveryError(error)
    if (kind.kind === 'none') {
      return null
    }
    if (kind.kind === 'named') {
      return t(`deliveries.error.${kind.code}`)
    }

    return kind.kind === 'http'
      ? t('deliveries.error.http', { status: kind.status })
      : t('deliveries.error.unknown')
  }

  const columns: DataTableColumn<WebhookDelivery>[] = [
    {
      key: 'event',
      header: t('deliveries.table.event'),
      render: (delivery: WebhookDelivery): ReactElement => (
        <span className={classes['name']}>
          <span className={classes['nameText']}>{eventLabel(delivery.event)}</span>
          <span className={classes['sub']}>{formatDateTime(delivery.createdAt)}</span>
        </span>
      ),
    },
    {
      key: 'state',
      header: t('deliveries.table.state'),
      nowrap: true,
      render: (delivery: WebhookDelivery): ReactElement => {
        const text: string | null = errorText(delivery.error)

        return (
          <span className={classes['state']}>
            <StatusBadge tone={STATE_TONE[delivery.state]}>
              {t(`deliveries.state.${delivery.state}`)}
            </StatusBadge>
            {text !== null && (
              <span
                className={classes['error']}
                title={delivery.error ?? undefined}
              >
                {text}
              </span>
            )}
            {delivery.state === 'pending' && delivery.nextAttemptAt !== null && (
              <span className={classes['sub']}>
                {t('deliveries.table.next', { date: formatDateTime(delivery.nextAttemptAt) })}
              </span>
            )}
          </span>
        )
      },
    },
    {
      key: 'response',
      header: t('deliveries.table.response'),
      nowrap: true,
      render: (delivery: WebhookDelivery): ReactElement => (
        <span className={classes['name']}>
          <span>
            {[
              delivery.responseStatus === null ? null : String(delivery.responseStatus),
              delivery.durationMs === null
                ? null
                : t('deliveries.table.duration', { ms: delivery.durationMs }),
            ]
              .filter((part: string | null): boolean => part !== null)
              .join(' - ')}
          </span>
          <span className={classes['sub']}>
            {t('deliveries.table.attemptCount', { count: delivery.attempts })}
          </span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('deliveries.table.actions')}</span>,
      align: 'right',
      render: (delivery: WebhookDelivery): ReactElement | null =>
        delivery.state === 'dead' ? (
          <DefaultButton
            size="sm"
            loading={replaying === delivery.id}
            aria-label={t('deliveries.table.replayLabel', {
              event: eventLabel(delivery.event),
            })}
            onClick={(): void => onReplay(delivery)}
          >
            {t('deliveries.replay')}
          </DefaultButton>
        ) : null,
    },
  ]

  return (
    <DataTable
      embedded
      density="audit"
      columns={columns}
      rows={deliveries}
      getRowKey={(delivery: WebhookDelivery): string => delivery.id}
      caption={t('deliveries.table.caption')}
    />
  )
}
