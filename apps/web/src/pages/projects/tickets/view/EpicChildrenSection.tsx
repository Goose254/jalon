// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { useIssuesQuery } from '@/hooks/issues/useIssueQueries'
import { PointsBadge } from '@/pages/projects/tickets/shared/PointsBadge'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import sharedClasses from '@/pages/projects/tickets/shared/Tickets.module.css'
import { TypeIcon } from '@/pages/projects/tickets/shared/TypeIcon'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { projectPath, ticketPath } from '@/router/constants'
import type { Issue, IssueFilters, IssuePage } from '@/types/issues/issues.types'

/** Enfants d'un epic dans l'ordre des numéros. */
const childrenOf = (epicId: string): IssueFilters => ({
  parent: epicId,
  sort: 'number',
  order: 'asc',
})

/**
 * « Tickets de l'epic » : les tickets enfants avec leur statut et leurs points, et un lien vers la liste des
 * tickets du projet filtrée sur cet epic.
 */
export const EpicChildrenSection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue } = context
  const query = useIssuesQuery(project.id, childrenOf(issue.id))
  const children: Issue[] = (query.data?.pages ?? []).flatMap(
    (page: IssuePage): Issue[] => page.issues,
  )

  const columns: DataTableColumn<Issue>[] = [
    {
      key: 'key',
      header: t('list.columns.key'),
      nowrap: true,
      render: (child: Issue): ReactElement => (
        <span className={sharedClasses['keyText']}>{child.key}</span>
      ),
    },
    {
      key: 'type',
      header: <span className="jl-sr-only">{t('list.columns.type')}</span>,
      render: (child: Issue): ReactElement => <TypeIcon type={child.type} />,
    },
    {
      key: 'title',
      header: t('list.columns.title'),
      render: (child: Issue): ReactElement => (
        <Link
          to={ticketPath(project.id, child.number)}
          className={sharedClasses['titleLink']}
        >
          {child.title}
        </Link>
      ),
    },
    {
      key: 'status',
      header: t('list.columns.status'),
      nowrap: true,
      render: (child: Issue): ReactElement => <StatusPill status={child.status} />,
    },
    {
      key: 'points',
      header: t('list.columns.points'),
      nowrap: true,
      align: 'right',
      render: (child: Issue): ReactElement => <PointsBadge points={child.points} />,
    },
  ]

  return (
    <Box
      component="section"
      aria-labelledby="epic-children"
      className={classes['section']}
    >
      <Box className={classes['sectionHead']}>
        <SectionTitle
          level={2}
          id="epic-children"
        >
          {t('epicChildren.title')}
        </SectionTitle>
        <Link
          to={`${projectPath(project.id)}?parent=${encodeURIComponent(issue.id)}`}
          className={classes['parentLink']}
        >
          {t('epicChildren.all')}
        </Link>
      </Box>
      {query.isError ? (
        <p className={classes['empty']}>{t('epicChildren.failed')}</p>
      ) : query.data === undefined ? (
        <LoadingState
          variant="section"
          label={t('epicChildren.loading')}
        />
      ) : children.length === 0 ? (
        <p className={classes['empty']}>{t('epicChildren.none')}</p>
      ) : (
        <DataTable
          columns={columns}
          rows={children}
          getRowKey={(child: Issue): string => child.id}
          caption={t('epicChildren.caption', { key: issue.key })}
          density="compact"
        />
      )}
    </Box>
  )
}
