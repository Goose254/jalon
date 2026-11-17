// -- Imports bibliothèques --
import type { KeyboardEvent, MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ProjectCell } from '@/pages/projects/tickets/list/ProjectCell'
import { TICKET_COLUMN_HIDE_BELOW } from '@/pages/projects/tickets/list/list.constants'
import type { TicketsTableProps } from '@/pages/projects/tickets/list/list.types'
import { projectOf } from '@/pages/projects/tickets/list/projectCell.utils'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { PriorityMark } from '@/pages/projects/tickets/shared/PriorityMark'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import { ticketPath } from '@/router/constants'
import type { Issue } from '@/types/issues/issues.types'
import { formatRelative } from '@/utils/date.utils'

/**
 * Tableau des tickets : clé, type, titre, statut, priorité, responsable, version et points (dans une liste de
 * projet) et dernière modification ; une ligne ouvre le ticket. Avec `projects`, une colonne nomme le projet de
 * chaque ticket (liste sur tous les projets).
 */
export const TicketsTable = ({
  issues,
  projects,
  caption,
  empty,
  filtered,
  canCreate = false,
  onCreate,
  onClear,
}: TicketsTableProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()

  const columns: DataTableColumn<Issue>[] = [
    {
      key: 'key',
      header: t('list.columns.key'),
      nowrap: true,
      render: (issue: Issue): ReactElement => (
        <span className={classes['keyText']}>{issue.key}</span>
      ),
    },
    ...(projects === undefined
      ? []
      : [
          {
            key: 'project',
            header: t('mine.project'),
            render: (issue: Issue): ReactElement => (
              <ProjectCell project={projectOf(projects, issue)} />
            ),
          },
        ]),
    {
      key: 'type',
      header: <span className="jl-sr-only">{t('list.columns.type')}</span>,
      render: (issue: Issue): ReactElement => <TypeIcon type={issue.type} />,
    },
    {
      key: 'title',
      header: t('list.columns.title'),
      grow: true,
      render: (issue: Issue): ReactElement => (
        <Link
          to={ticketPath(issue.projectId, issue.number)}
          className={classes['titleLink']}
          title={issue.title}
          onClick={(event: MouseEvent<HTMLAnchorElement>): void => event.stopPropagation()}
          onKeyDown={(event: KeyboardEvent<HTMLAnchorElement>): void => event.stopPropagation()}
        >
          {issue.title}
        </Link>
      ),
    },
    {
      key: 'status',
      header: t('list.columns.status'),
      nowrap: true,
      render: (issue: Issue): ReactElement => (
        <span className={classes['statusCell']}>
          <StatusPill status={issue.status} />
        </span>
      ),
    },
    {
      key: 'priority',
      header: t('list.columns.priority'),
      nowrap: true,
      render: (issue: Issue): ReactElement => <PriorityMark priority={issue.priority} />,
    },
    {
      key: 'assignee',
      header: t('list.columns.assignee'),
      render: (issue: Issue): ReactElement => <PersonLabel person={issue.assignee} />,
    },
    ...(projects === undefined
      ? [
          {
            key: 'version',
            header: t('list.columns.version'),
            nowrap: true,
            muted: true,
            hideBelow: TICKET_COLUMN_HIDE_BELOW.version,
            render: (issue: Issue): ReactElement => (
              <span className={classes['versionCell']}>{issue.fixVersion?.name}</span>
            ),
          },
          {
            key: 'points',
            header: t('list.columns.points'),
            nowrap: true,
            align: 'right' as const,
            hideBelow: TICKET_COLUMN_HIDE_BELOW.points,
            render: (issue: Issue): ReactElement => <PointsBadge points={issue.points} />,
          },
        ]
      : []),
    {
      key: 'updated',
      header: t('list.columns.updated'),
      nowrap: true,
      muted: true,
      hideBelow: TICKET_COLUMN_HIDE_BELOW.updated,
      render: (issue: Issue): string => formatRelative(issue.updatedAt),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={issues}
      getRowKey={(issue: Issue): string => issue.id}
      caption={caption ?? t('list.caption')}
      // La colonne du projet serre le tableau : la densité du journal, aux marges plus étroites, le garde dans sa carte.
      density={projects === undefined ? 'compact' : 'audit'}
      onRowClick={(issue: Issue): void => void navigate(ticketPath(issue.projectId, issue.number))}
      emptyState={
        filtered ? (
          <EmptyState
            title={t('list.empty.filteredTitle')}
            description={t('list.empty.filteredText')}
            actions={<SecondaryButton onClick={onClear}>{t('list.filters.clear')}</SecondaryButton>}
          />
        ) : (
          <EmptyState
            title={empty?.title ?? t('list.empty.title')}
            description={
              empty?.text ?? (canCreate ? t('list.empty.textCreate') : t('list.empty.text'))
            }
            actions={
              canCreate && onCreate !== undefined ? (
                <PrimaryButton onClick={onCreate}>{t('list.create')}</PrimaryButton>
              ) : undefined
            }
          />
        )
      }
    />
  )
}
