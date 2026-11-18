// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/projects/Projects.module.css'
import type { OrphansTableProps } from '@/pages/admin/spaces/spaces.types'
import type { PageOrphan } from '@/types/spaces/spaces.types'
import { formatDateTime } from '@/utils/date.utils'

/** Pages restreintes sans lecteur : l'espace et la date depuis laquelle plus personne ne les voit, jamais le titre. */
export const OrphansTable = ({ orphans, onLift }: OrphansTableProps): ReactElement => {
  const { t } = useTranslation('spaces')

  const columns: DataTableColumn<PageOrphan>[] = [
    {
      key: 'space',
      header: t('admin.orphans.table.space'),
      nowrap: true,
      render: (orphan: PageOrphan): ReactElement => (
        <span className={classes['key']}>{orphan.spaceKey}</span>
      ),
    },
    {
      key: 'page',
      header: t('admin.orphans.table.page'),
      muted: true,
      render: (orphan: PageOrphan): string => orphan.pageId,
    },
    {
      key: 'since',
      header: t('admin.orphans.table.since'),
      muted: true,
      nowrap: true,
      render: (orphan: PageOrphan): string => formatDateTime(orphan.since),
    },
    {
      key: 'lift',
      header: <span className="jl-sr-only">{t('admin.orphans.table.action')}</span>,
      align: 'right',
      render: (orphan: PageOrphan): ReactElement => (
        <DefaultButton
          size="sm"
          aria-label={t('admin.orphans.table.liftLabel', { space: orphan.spaceKey })}
          onClick={(): void => onLift(orphan)}
        >
          {t('admin.orphans.lift.open')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={orphans}
      getRowKey={(orphan: PageOrphan): string => orphan.pageId}
      caption={t('admin.orphans.table.caption')}
      reveal
      emptyState={
        <EmptyState
          title={t('admin.orphans.empty.title')}
          description={t('admin.orphans.empty.text')}
        />
      }
    />
  )
}
