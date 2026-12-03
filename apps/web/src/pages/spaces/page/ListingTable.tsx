// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { useListingQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import { LISTING_ORDERS, orderOfValue } from '@/pages/spaces/page/listing.utils'
import type { ListingTableProps } from '@/pages/spaces/page/page.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import type { ListingItem, ListingOrder } from '@/types/spaces/spaces.types'
import { formatRelative } from '@/utils/date.utils'

/** Contenu d'un dossier (ou de la racine d'un espace) en liste : icône et titre, genre, dernière modification et par qui. */
export const ListingTable = ({ space, folderId, pagePath }: ListingTableProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const [order, setOrder] = useState<ListingOrder>({ sort: 'manual', order: 'asc' })
  const listing = useListingQuery(space.id, folderId, order)

  if (listing.isError) {
    return (
      <SpaceFailure
        error={listing.error}
        onRetry={(): void => void listing.refetch()}
      />
    )
  }
  if (listing.data === undefined) {
    return (
      <LoadingState
        variant="section"
        label={t('folder.loading')}
      />
    )
  }

  const columns: DataTableColumn<ListingItem>[] = [
    {
      key: 'title',
      header: t('folder.table.title'),
      grow: true,
      render: (item: ListingItem): ReactElement => (
        <Link
          to={pagePath(item.id)}
          className={classes['listingTitle']}
        >
          <PageIcon
            kind={item.kind}
            icon={item.icon}
            color={item.iconColor}
          />
          {item.title}
        </Link>
      ),
    },
    {
      key: 'kind',
      header: t('folder.table.kind'),
      nowrap: true,
      hideBelow: 520,
      render: (item: ListingItem): ReactElement => (
        <StatusBadge tone="neutral">
          {item.kind === 'folder' ? t('folder.kind.folder') : t('folder.kind.page')}
        </StatusBadge>
      ),
    },
    {
      key: 'updated',
      header: t('folder.table.updated'),
      nowrap: true,
      muted: true,
      hideBelow: 640,
      render: (item: ListingItem): string => formatRelative(item.updatedAt),
    },
    {
      key: 'editor',
      header: t('folder.table.editor'),
      nowrap: true,
      muted: true,
      hideBelow: 760,
      render: (item: ListingItem): string => item.lastEditor?.displayName ?? '',
    },
  ]

  return (
    <>
      <Box className={classes['listingSort']}>
        <SelectField
          label={t('folder.sort.label')}
          value={`${order.sort}:${order.order}`}
          options={LISTING_ORDERS.map((value: string): SelectOption => ({
            value,
            label: t(`folder.sort.${value.replace(':', '_')}` as 'folder.sort.label'),
          }))}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setOrder(orderOfValue(event.currentTarget.value))
          }
        />
      </Box>
      <DataTable
        columns={columns}
        rows={listing.data.items}
        getRowKey={(item: ListingItem): string => item.id}
        caption={t('folder.table.caption')}
        density="compact"
        onRowClick={(item: ListingItem): void => void navigate(pagePath(item.id))}
        emptyState={<p className={classes['note']}>{t('folder.empty')}</p>}
      />
      {listing.data.truncated && <p className={classes['note']}>{t('folder.truncated')}</p>}
    </>
  )
}
