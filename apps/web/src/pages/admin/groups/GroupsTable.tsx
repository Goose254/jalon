// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { GroupsTableProps } from '@/pages/admin/groups/groups.types'
import type { AdminGroup } from '@/types/admin/authz.types'

/** Groupes locaux avec leur effectif ; une ligne ouvre le panneau du groupe. */
export const GroupsTable = ({ groups, onOpen }: GroupsTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AdminGroup>[] = [
    {
      key: 'name',
      header: t('groups.table.name'),
      render: (group: AdminGroup): ReactElement => (
        <span className={classes['groupName']}>{group.name}</span>
      ),
    },
    {
      key: 'members',
      header: t('groups.table.members'),
      muted: true,
      render: (group: AdminGroup): string =>
        t('groups.table.memberCount', { count: group.memberCount }),
    },
    {
      key: 'open',
      header: <span className="jl-sr-only">{t('groups.table.open')}</span>,
      align: 'right',
      render: (): ReactElement => (
        <span className={classes['chevron']}>
          <Icon name="chevR" />
        </span>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={groups}
      getRowKey={(group: AdminGroup): string => group.id}
      caption={t('groups.table.caption')}
      onRowClick={onOpen}
      reveal
      emptyState={
        <EmptyState
          title={t('groups.empty.title')}
          description={t('groups.empty.text')}
        />
      }
    />
  )
}
