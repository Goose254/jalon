// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import type { ProjectsTableProps } from '@/pages/projects/list/list.types'
import classes from '@/pages/projects/shared/Projects.module.css'
import type { Project } from '@/types/projects/projects.types'
import { accessLevelOf } from '@/utils/projectRole.utils'

/** Tableau des projets : une ligne par projet, cliquable pour l'ouvrir. */
export const ProjectsTable = ({
  projects,
  filtered,
  canCreate,
  onCreate,
  onOpen,
}: ProjectsTableProps): ReactElement => {
  const { t } = useTranslation('projects')

  const columns: DataTableColumn<Project>[] = [
    {
      key: 'key',
      header: t('list.table.key'),
      nowrap: true,
      render: (project: Project): ReactElement => (
        <span className={classes['keyCell']}>{project.key}</span>
      ),
    },
    {
      key: 'name',
      header: t('list.table.name'),
      render: (project: Project): ReactElement => (
        <span className={classes['projectName']}>
          {project.name}
          {project.archivedAt !== null && (
            <StatusBadge tone="neutral">{t('list.table.archived')}</StatusBadge>
          )}
        </span>
      ),
    },
    {
      key: 'category',
      header: t('list.table.category'),
      muted: true,
      render: (project: Project): string => project.category ?? t('list.table.noCategory'),
    },
    {
      key: 'lead',
      header: t('list.table.lead'),
      muted: true,
      render: (project: Project): string => project.lead?.displayName ?? t('list.table.noLead'),
    },
    {
      key: 'role',
      header: t('list.table.role'),
      nowrap: true,
      render: (project: Project): ReactElement => (
        <StatusBadge tone="outline">
          {t(`list.role.${accessLevelOf(project.permissions)}`)}
        </StatusBadge>
      ),
    },
    {
      key: 'open',
      header: <span className="jl-sr-only">{t('list.table.open')}</span>,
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
      rows={projects}
      getRowKey={(project: Project): string => project.id}
      caption={t('list.table.caption')}
      onRowClick={onOpen}
      isRowMuted={(project: Project): boolean => project.archivedAt !== null}
      reveal
      emptyState={
        filtered ? (
          <EmptyState
            title={t('list.empty.filteredTitle')}
            description={t('list.empty.filteredText')}
          />
        ) : (
          <EmptyState
            title={t('list.empty.title')}
            description={canCreate ? t('list.empty.textCreate') : t('list.empty.textJoin')}
            actions={
              canCreate ? (
                <PrimaryButton
                  leftSection={<Icon name="plus" />}
                  onClick={onCreate}
                >
                  {t('list.create')}
                </PrimaryButton>
              ) : undefined
            }
          />
        )
      }
    />
  )
}
