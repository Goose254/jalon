// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { useIssueFilters } from '@/hooks/issues/useIssueFilters'
import { useIssuesQuery } from '@/hooks/issues/useIssueQueries'
import { useFieldsQuery, useWorkflowQuery } from '@/hooks/issues/useProjectDefinitions'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { CreateTicketDialog } from '@/pages/projects/tickets/create/CreateTicketDialog'
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import classes from '@/pages/projects/tickets/list/List.module.css'
import { TicketsMore } from '@/pages/projects/tickets/list/TicketsMore'
import { TicketsTable } from '@/pages/projects/tickets/list/TicketsTable'
import { TicketsToolbar } from '@/pages/projects/tickets/list/TicketsToolbar'
import type { Issue, IssuePage } from '@/types/issues/issues.types'

/** Onglet des tickets : filtres et tri portés par l'adresse, tableau à curseur (« Charger plus ») et création. */
export const ProjectTicketsTab = (): ReactElement => {
  const { project } = useProjectContext()
  const filters = useIssueFilters()
  const workflow = useWorkflowQuery(project.id)
  const fields = useFieldsQuery(project.id)
  const { people } = useProjectPeople(project.id)
  const query = useIssuesQuery(project.id, filters.filters)
  const [creating, setCreating] = useState<boolean>(false)
  const canCreate: boolean =
    project.permissions.includes('issue.create') && project.archivedAt === null

  const failed = workflow.isError ? workflow : query.isError ? query : null
  if (failed !== null) {
    return (
      <ProjectFailure
        error={failed.error as Error}
        onRetry={(): void => {
          void workflow.refetch()
          void query.refetch()
        }}
      />
    )
  }
  if (workflow.data === undefined || query.data === undefined) {
    return <TableSkeleton />
  }

  const scope: FilterScope = {
    projectId: project.id,
    workflow: workflow.data,
    fields: fields.data ?? [],
    people,
    projects: [],
    sprintsEnabled: project.sprintsEnabled,
    canShare: project.permissions.includes('project.settings.manage'),
    defaultSort: 'number',
    filters,
  }
  const issues: Issue[] = query.data.pages.flatMap((page: IssuePage): Issue[] => page.issues)

  return (
    <>
      <TicketsToolbar
        scope={scope}
        canCreate={canCreate}
        onCreate={(): void => setCreating(true)}
      />
      <Box
        className={query.isPlaceholderData ? classes['busy'] : undefined}
        aria-busy={query.isPlaceholderData}
      >
        <TicketsTable
          issues={issues}
          filtered={filters.active}
          canCreate={canCreate}
          onCreate={(): void => setCreating(true)}
          onClear={filters.clear}
        />
      </Box>
      <TicketsMore
        count={issues.length}
        hasNext={query.hasNextPage}
        loading={query.isFetchingNextPage}
        onMore={(): void => void query.fetchNextPage()}
      />
      {canCreate && (
        <CreateTicketDialog
          project={project}
          opened={creating}
          workflow={workflow.data}
          fields={fields.data ?? null}
          people={people}
          onClose={(): void => setCreating(false)}
        />
      )}
    </>
  )
}
