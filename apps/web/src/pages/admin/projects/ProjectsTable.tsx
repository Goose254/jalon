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
import type { ProjectsTableProps } from '@/pages/admin/projects/projects.types'
import type { AdminProject } from '@/types/admin/authz.types'

/** Projets de l'instance : clé, nom, responsable, effectif et état. Rien du contenu, seulement de quoi les reconnaître. */
export const ProjectsTable = ({
  projects,
  filtered,
  onGrant,
}: ProjectsTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<AdminProject>[] = [
    {
      key: 'key',
      header: t('adminProjects.table.key'),
      nowrap: true,
      render: (project: AdminProject): ReactElement => (
        <span className={classes['key']}>{project.key}</span>
      ),
    },
    {
      key: 'name',
      header: t('adminProjects.table.name'),
      render: (project: AdminProject): ReactElement => (
        <span className={classes['name']}>{project.name}</span>
      ),
    },
    {
      key: 'lead',
      header: t('adminProjects.table.lead'),
      muted: true,
      render: (project: AdminProject): string =>
        project.lead?.displayName ?? t('adminProjects.table.noLead'),
    },
    {
      key: 'members',
      header: t('adminProjects.table.members'),
      muted: true,
      nowrap: true,
      render: (project: AdminProject): string =>
        t('adminProjects.table.memberCount', { count: project.memberCount }),
    },
    {
      key: 'state',
      header: t('adminProjects.table.state'),
      render: (project: AdminProject): ReactElement =>
        project.archived ? (
          <StatusBadge tone="neutral">{t('adminProjects.state.archived')}</StatusBadge>
        ) : (
          <StatusBadge tone="ok">{t('adminProjects.state.active')}</StatusBadge>
        ),
    },
    {
      key: 'grant',
      header: <span className="jl-sr-only">{t('adminProjects.table.action')}</span>,
      align: 'right',
      render: (project: AdminProject): ReactElement => (
        <DefaultButton
          size="sm"
          aria-label={t('adminProjects.table.grantLabel', { name: project.name })}
          onClick={(): void => onGrant(project)}
        >
          {t('adminProjects.grant.open')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={projects}
      getRowKey={(project: AdminProject): string => project.id}
      caption={t('adminProjects.table.caption')}
      isRowMuted={(project: AdminProject): boolean => project.archived}
      reveal
      emptyState={
        <EmptyState
          title={t('adminProjects.empty.title')}
          description={filtered ? t('adminProjects.empty.text') : t('adminProjects.empty.none')}
        />
      }
    />
  )
}
