// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { EventBadges } from '@/pages/projects/settings/webhooks/EventBadges'
import { WebhookStateCell } from '@/pages/projects/settings/webhooks/WebhookStateCell'
import classes from '@/pages/projects/settings/webhooks/Webhooks.module.css'
import type { WebhooksTableProps } from '@/pages/projects/settings/webhooks/webhooks.types'
import { splitUrl, type SplitUrl } from '@/pages/projects/settings/webhooks/webhooks.utils'
import type { Webhook } from '@/types/integrations/webhooks.types'

/** Webhooks du projet : nom, adresse (hôte en valeur), événements, état et menu des actions. */
export const WebhooksTable = ({
  webhooks,
  onEdit,
  onToggle,
  onTest,
  onRotate,
  onDeliveries,
  onDelete,
}: WebhooksTableProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const columns: DataTableColumn<Webhook>[] = [
    {
      key: 'name',
      header: t('webhooks.table.name'),
      render: (webhook: Webhook): ReactElement => {
        const url: SplitUrl = splitUrl(webhook.url)

        return (
          <span className={classes['name']}>
            <span className={classes['nameText']}>{webhook.name}</span>
            <span
              className={classes['url']}
              title={webhook.url}
            >
              {url.head}
              <wbr />
              <span className={classes['urlHost']}>{url.host}</span>
              <wbr />
              {url.tail}
            </span>
          </span>
        )
      },
    },
    {
      key: 'events',
      header: t('webhooks.table.events'),
      hideBelow: 600,
      render: (webhook: Webhook): ReactElement => <EventBadges events={webhook.events} />,
    },
    {
      key: 'state',
      header: t('webhooks.table.state'),
      nowrap: true,
      render: (webhook: Webhook): ReactElement => <WebhookStateCell webhook={webhook} />,
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('webhooks.table.actions')}</span>,
      align: 'right',
      render: (webhook: Webhook): ReactElement => (
        <ActionMenu
          label={t('webhooks.table.menu', { name: webhook.name })}
          items={[
            {
              key: 'edit',
              label: t('webhooks.actions.edit'),
              onSelect: (): void => onEdit(webhook),
            },
            {
              key: 'toggle',
              label: webhook.enabled ? t('webhooks.actions.disable') : t('webhooks.actions.enable'),
              onSelect: (): void => onToggle(webhook),
            },
            {
              key: 'test',
              label: t('webhooks.actions.test'),
              onSelect: (): void => onTest(webhook),
            },
            {
              key: 'rotate',
              label: t('webhooks.actions.rotate'),
              onSelect: (): void => onRotate(webhook),
            },
            {
              key: 'deliveries',
              label: t('webhooks.actions.deliveries'),
              onSelect: (): void => onDeliveries(webhook),
            },
            {
              key: 'delete',
              label: t('webhooks.actions.delete'),
              tone: 'danger',
              onSelect: (): void => onDelete(webhook),
            },
          ]}
        />
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={webhooks}
      getRowKey={(webhook: Webhook): string => webhook.id}
      caption={t('webhooks.table.caption')}
      isRowMuted={(webhook: Webhook): boolean => !webhook.enabled}
      emptyState={
        <EmptyState
          title={t('webhooks.empty.title')}
          description={t('webhooks.empty.text')}
        />
      }
    />
  )
}
