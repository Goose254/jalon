// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import { TokenCell } from '@/pages/admin/integrations/TokenCell'
import type { ConnectionsTableProps } from '@/pages/admin/integrations/integrations.types'
import type { GitlabConnection } from '@/types/gitlab/gitlab.types'

/** Connexions GitLab : nom et adresse, compte robot, jeton et expiration, projets liés, modification et suppression. */
export const ConnectionsTable = ({
  connections,
  onEdit,
  onDelete,
}: ConnectionsTableProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  const columns: DataTableColumn<GitlabConnection>[] = [
    {
      key: 'name',
      header: t('admin.table.name'),
      render: (connection: GitlabConnection): ReactElement => (
        <span className={classes['name']}>
          <span className={classes['nameText']}>{connection.name}</span>
          <span
            className={classes['address']}
            title={connection.baseUrl}
          >
            {connection.baseUrl}
          </span>
        </span>
      ),
    },
    {
      key: 'bot',
      header: t('admin.table.bot'),
      hideBelow: 860,
      nowrap: true,
      render: (connection: GitlabConnection): ReactElement => (
        <span className={classes['bot']}>
          <span>{connection.bot.name}</span>
          <span className={classes['address']}>{`@${connection.bot.username}`}</span>
        </span>
      ),
    },
    {
      key: 'token',
      header: t('admin.table.token'),
      nowrap: true,
      render: (connection: GitlabConnection): ReactElement => <TokenCell connection={connection} />,
    },
    {
      key: 'links',
      header: t('admin.table.projects'),
      hideBelow: 760,
      muted: true,
      nowrap: true,
      render: (connection: GitlabConnection): string =>
        t('admin.table.linkCount', { count: connection.linkCount }),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('admin.table.actions')}</span>,
      align: 'right',
      render: (connection: GitlabConnection): ReactElement => (
        <Box className={classes['actions']}>
          <DefaultButton
            size="sm"
            aria-label={t('admin.table.editLabel', { name: connection.name })}
            onClick={(): void => onEdit(connection)}
          >
            {t('common.edit')}
          </DefaultButton>
          <DangerButton
            size="sm"
            aria-label={t('admin.table.deleteLabel', { name: connection.name })}
            onClick={(): void => onDelete(connection)}
          >
            {t('common.delete')}
          </DangerButton>
        </Box>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={connections}
      getRowKey={(connection: GitlabConnection): string => connection.id}
      caption={t('admin.table.caption')}
      reveal
      emptyState={
        <EmptyState
          title={t('admin.empty.title')}
          description={t('admin.empty.text')}
        />
      }
    />
  )
}
