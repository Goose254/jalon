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
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import sharedClasses from '@/pages/projects/tickets/shared/Tickets.module.css'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AddSubtaskForm } from '@/pages/projects/tickets/view/subtasks/AddSubtaskForm'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { projectPath, ticketPath } from '@/router/constants'
import type { Issue, IssueFilters, IssuePage } from '@/types/issues/issues.types'

const subtasksOf = (parentId: string): IssueFilters => ({
  parent: parentId,
  sort: 'number',
  order: 'asc',
})

/**
 * « Sous-tâches » d'un ticket : leur état et leur responsable, l'avancement, et l'ajout rapide. Les sous-tâches ont
 * leur propre clé, statut, responsable et historique : chacune s'ouvre comme un ticket.
 */
export const SubtasksSection = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const { project, issue } = context
  const query = useIssuesQuery(project.id, subtasksOf(issue.id))
  const children: Issue[] = (query.data?.pages ?? []).flatMap(
    (page: IssuePage): Issue[] => page.issues,
  )
  const canAdd: boolean =
    project.permissions.includes('issue.create') && project.archivedAt === null
  if (issue.type.isEpic || issue.type.isSubtask || (issue.subtaskCount === 0 && !canAdd)) {
    return null
  }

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
      key: 'assignee',
      header: t('list.columns.assignee'),
      render: (child: Issue): ReactElement => <PersonLabel person={child.assignee} />,
    },
  ]

  return (
    <Box
      component="section"
      aria-labelledby="subtasks"
      className={classes['section']}
    >
      <Box className={classes['sectionHead']}>
        <SectionTitle
          level={2}
          id="subtasks"
        >
          {t('subtasks.title')}
        </SectionTitle>
        {issue.subtaskCount > 0 && (
          <span className={classes['empty']}>
            {t('subtasks.progress', { done: issue.subtaskDone, total: issue.subtaskCount })}
          </span>
        )}
        {issue.subtaskCount > 0 && (
          <Link
            to={`${projectPath(project.id)}?parent=${encodeURIComponent(issue.id)}`}
            className={classes['parentLink']}
          >
            {t('subtasks.all')}
          </Link>
        )}
      </Box>
      {query.isError ? (
        <p className={classes['empty']}>{t('subtasks.failed')}</p>
      ) : query.data === undefined ? (
        <LoadingState
          variant="section"
          label={t('subtasks.loading')}
        />
      ) : children.length === 0 ? (
        <p className={classes['empty']}>{t('subtasks.none')}</p>
      ) : (
        <DataTable
          columns={columns}
          rows={children}
          getRowKey={(child: Issue): string => child.id}
          caption={t('subtasks.caption', { key: issue.key })}
          density="compact"
        />
      )}
      {canAdd && <AddSubtaskForm context={context} />}
    </Box>
  )
}
