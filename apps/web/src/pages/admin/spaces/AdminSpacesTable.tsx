// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/projects/Projects.module.css'
import type { AdminSpacesTableProps } from '@/pages/admin/spaces/spaces.types'
import type { AdminSpace } from '@/types/spaces/spaces.types'

/** Espaces de l'instance : clé, nom, nature, membres, pages et état. Rien du contenu, seulement de quoi les reconnaître. */
export const AdminSpacesTable = ({
  spaces,
  filtered,
  onGrant,
}: AdminSpacesTableProps): ReactElement => {
  const { t } = useTranslation('spaces')

  const columns: DataTableColumn<AdminSpace>[] = [
    {
      key: 'key',
      header: t('admin.spaces.table.key'),
      nowrap: true,
      render: (space: AdminSpace): ReactElement => (
        <span className={classes['key']}>{space.key}</span>
      ),
    },
    {
      key: 'name',
      header: t('admin.spaces.table.name'),
      render: (space: AdminSpace): ReactElement => (
        <span className={classes['name']}>{space.name}</span>
      ),
    },
    {
      key: 'kind',
      header: t('admin.spaces.table.kind'),
      render: (space: AdminSpace): ReactElement =>
        space.projectId === null ? (
          <StatusBadge tone="outline">{t('list.kind.standalone')}</StatusBadge>
        ) : (
          <StatusBadge tone="info">{t('list.kind.knowledgeBase')}</StatusBadge>
        ),
    },
    {
      key: 'members',
      header: t('admin.spaces.table.members'),
      muted: true,
      nowrap: true,
      render: (space: AdminSpace): string =>
        t('admin.spaces.table.memberCount', { count: space.memberCount }),
    },
    {
      key: 'pages',
      header: t('admin.spaces.table.pages'),
      muted: true,
      nowrap: true,
      render: (space: AdminSpace): string =>
        t('admin.spaces.table.pageCount', { count: space.pageCount }),
    },
    {
      key: 'state',
      header: t('admin.spaces.table.state'),
      render: (space: AdminSpace): ReactElement =>
        space.archived ? (
          <StatusBadge tone="neutral">{t('admin.spaces.state.archived')}</StatusBadge>
        ) : (
          <StatusBadge tone="ok">{t('admin.spaces.state.active')}</StatusBadge>
        ),
    },
    {
      key: 'grant',
      header: <span className="jl-sr-only">{t('admin.spaces.table.action')}</span>,
      align: 'right',
      render: (space: AdminSpace): ReactElement | null =>
        space.projectId === null ? (
          <DefaultButton
            size="sm"
            aria-label={t('admin.spaces.table.grantLabel', { name: space.name })}
            onClick={(): void => onGrant(space)}
          >
            {t('admin.spaces.grant.open')}
          </DefaultButton>
        ) : null,
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={spaces}
      getRowKey={(space: AdminSpace): string => space.id}
      caption={t('admin.spaces.table.caption')}
      isRowMuted={(space: AdminSpace): boolean => space.archived}
      reveal
      emptyState={
        <EmptyState
          title={t('admin.spaces.empty.title')}
          description={filtered ? t('admin.spaces.empty.text') : t('admin.spaces.empty.none')}
        />
      }
    />
  )
}
