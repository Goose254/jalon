// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { RolesTableProps } from '@/pages/admin/roles/roles.types'
import type { AdminRole } from '@/types/admin/authz.types'
import { roleLabel } from '@/utils/roleLabels'

/** Rôles d'une portée : nom (rôles système en français), pastille « Système », clés et accords. Une ligne ouvre l'éditeur. */
export const RolesTable = ({ roles, scope, onOpen }: RolesTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AdminRole>[] = [
    {
      key: 'name',
      header: t('roles.table.name'),
      render: (role: AdminRole): ReactElement => (
        <Box className={classes['roleName']}>
          {roleLabel(role)}
          {role.isSystem && <StatusBadge tone="outline">{t('roles.system')}</StatusBadge>}
        </Box>
      ),
    },
    {
      key: 'keys',
      header: t('roles.table.keys'),
      muted: true,
      render: (role: AdminRole): string => t('roles.table.keyCount', { count: role.keys.length }),
    },
    {
      key: 'grants',
      header: t('roles.table.grants'),
      muted: true,
      render: (role: AdminRole): string => t('roles.table.grantCount', { count: role.grantCount }),
    },
    {
      key: 'open',
      header: <span className="jl-sr-only">{t('roles.table.open')}</span>,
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
      rows={roles}
      getRowKey={(role: AdminRole): string => role.id}
      caption={t(`roles.table.caption.${scope}`)}
      onRowClick={onOpen}
      reveal
      emptyState={
        <EmptyState
          title={t('roles.empty.title')}
          description={t('roles.empty.text')}
        />
      }
    />
  )
}
