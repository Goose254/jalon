// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import type { DeadEventsTableProps } from '@/pages/projects/settings/gitlab/events/events.types'
import { errorCodeOf, kindOf } from '@/pages/projects/settings/gitlab/events/events.utils'
import type { DeadEvent } from '@/types/gitlab/gitlab.types'
import { formatDateTime } from '@/utils/date.utils'

/** Événements abandonnés : dépôt, genre, date de réception, essais, cause en clair et rejeu. */
export const DeadEventsTable = ({
  events,
  onReplay,
  replaying,
}: DeadEventsTableProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  const columns: DataTableColumn<DeadEvent>[] = [
    {
      key: 'repository',
      header: t('events.table.repository'),
      grow: true,
      render: (event: DeadEvent): string => event.repository,
    },
    {
      key: 'kind',
      header: t('events.table.kind'),
      nowrap: true,
      render: (event: DeadEvent): string => t(`events.kind.${kindOf(event.kind)}`),
    },
    {
      key: 'received',
      header: t('events.table.received'),
      hideBelow: 700,
      muted: true,
      nowrap: true,
      render: (event: DeadEvent): string => formatDateTime(event.receivedAt),
    },
    {
      key: 'attempts',
      header: t('events.table.attempts'),
      hideBelow: 620,
      muted: true,
      nowrap: true,
      render: (event: DeadEvent): string =>
        t('events.table.attemptCount', { count: event.attempts }),
    },
    {
      key: 'error',
      header: t('events.table.error'),
      render: (event: DeadEvent): ReactElement => (
        <span title={event.error ?? undefined}>
          {t(`events.error.${errorCodeOf(event.error)}`)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('events.table.actions')}</span>,
      align: 'right',
      render: (event: DeadEvent): ReactElement => (
        <DefaultButton
          size="sm"
          loading={replaying === event.id}
          aria-label={t('events.table.replayLabel', { repository: event.repository })}
          onClick={(): void => onReplay(event)}
        >
          {t('events.replay')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={events}
      getRowKey={(event: DeadEvent): string => event.id}
      caption={t('events.table.caption')}
    />
  )
}
