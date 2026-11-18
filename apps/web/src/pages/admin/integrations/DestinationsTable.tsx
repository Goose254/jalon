// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import type { DestinationsTableProps } from '@/pages/admin/integrations/integrations.types'
import type { WebhookDestination } from '@/types/integrations/webhooks.types'
import { formatShortDate } from '@/utils/date.utils'

/** Hôtes autorisés comme destinations des webhooks : l'hôte, la date d'ajout et le retrait. */
export const DestinationsTable = ({
  destinations,
  onRemove,
}: DestinationsTableProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const columns: DataTableColumn<WebhookDestination>[] = [
    {
      key: 'host',
      header: t('destinations.table.host'),
      render: (destination: WebhookDestination): ReactElement => (
        <span className={`${classes['nameText']} jl-mono`}>{destination.host}</span>
      ),
    },
    {
      key: 'added',
      header: t('destinations.table.added'),
      muted: true,
      nowrap: true,
      render: (destination: WebhookDestination): string => formatShortDate(destination.createdAt),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('destinations.table.actions')}</span>,
      align: 'right',
      render: (destination: WebhookDestination): ReactElement => (
        <DangerButton
          size="sm"
          aria-label={t('destinations.table.removeLabel', { host: destination.host })}
          onClick={(): void => onRemove(destination)}
        >
          {t('common.remove')}
        </DangerButton>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={destinations}
      getRowKey={(destination: WebhookDestination): string => destination.id}
      caption={t('destinations.table.caption')}
      emptyState={
        <EmptyState
          title={t('destinations.empty.title')}
          description={t('destinations.empty.text')}
        />
      }
    />
  )
}
