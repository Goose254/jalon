// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { GuestItemView } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { useGuestItems } from '@/hooks/guests/useGuestSpaceQueries'
import { useGuestTitle } from '@/hooks/guests/useGuestTitle'
import classes from '@/pages/guest/Guest.module.css'
import { GuestMissing } from '@/pages/guest/GuestMissing'
import { guestPagePath, guestTicketPath } from '@/router/constants'
import { formatRelative } from '@/utils/date.utils'

/** « Partagé avec vous » : les éléments que l'invité lit encore, les plus récemment modifiés d'abord. */
export const GuestItemsPage = (): ReactElement => {
  const { t } = useTranslation('guests')
  const items = useGuestItems()
  useGuestTitle(t('space.items.title'))

  const columns: DataTableColumn<GuestItemView>[] = [
    {
      key: 'item',
      header: t('space.items.item'),
      grow: true,
      render: (item: GuestItemView): ReactElement => (
        <Link
          to={item.kind === 'ticket' ? guestTicketPath(item.shareId) : guestPagePath(item.shareId)}
          className={classes['link']}
        >
          {item.key !== null && <span className={classes['key']}>{item.key} </span>}
          {item.title}
        </Link>
      ),
    },
    {
      key: 'kind',
      header: '',
      nowrap: true,
      render: (item: GuestItemView): ReactElement => (
        <StatusBadge tone="outline">{t(`space.kind.${item.kind}`)}</StatusBadge>
      ),
    },
    {
      key: 'scope',
      header: t('space.items.scope'),
      muted: true,
      hideBelow: 560,
      render: (item: GuestItemView): string => item.scopeName,
    },
    {
      key: 'level',
      header: t('space.items.level'),
      muted: true,
      hideBelow: 720,
      render: (item: GuestItemView): string => t(`space.level.${item.level}`),
    },
    {
      key: 'updated',
      header: t('space.items.updated'),
      muted: true,
      nowrap: true,
      hideBelow: 420,
      render: (item: GuestItemView): string => formatRelative(item.updatedAt),
    },
  ]

  return (
    <Box className={classes['stack']}>
      <PageHeader
        title={t('space.items.title')}
        subtitle={t('space.items.subtitle')}
      />
      {items.isPending && <LoadingState variant="section" />}
      {items.isError && (
        <GuestMissing
          missing={false}
          onRetry={(): void => void items.refetch()}
        />
      )}
      {items.data !== undefined && (
        <DataTable
          columns={columns}
          rows={items.data}
          getRowKey={(item: GuestItemView): string => item.shareId}
          caption={t('space.items.caption')}
          reveal
          emptyState={
            <EmptyState
              title={t('space.items.emptyTitle')}
              description={t('space.items.emptyText')}
            />
          }
        />
      )}
    </Box>
  )
}
