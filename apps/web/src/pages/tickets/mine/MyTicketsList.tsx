// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { useCrossIssuesQuery } from '@/hooks/issues/useIssueQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import classes from '@/pages/projects/tickets/list/List.module.css'
import { TicketsMore } from '@/pages/projects/tickets/list/TicketsMore'
import { TicketsTable } from '@/pages/projects/tickets/list/TicketsTable'
import { MyTicketsToolbar } from '@/pages/tickets/mine/MyTicketsToolbar'
import type { MyTicketsListProps } from '@/pages/tickets/mine/mine.types'
import { viewParamsOf } from '@/pages/tickets/mine/mine.utils'
import type { Issue, IssuePage } from '@/types/issues/issues.types'

/** Liste d'une vue de « Mes tickets » : la barre de filtres, le tableau avec la colonne du projet et le pied de liste. */
export const MyTicketsList = ({ view, filters, projects }: MyTicketsListProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const query = useCrossIssuesQuery(filters.filters)
  const scope: FilterScope = {
    projectId: null,
    workflow: null,
    fields: [],
    people: [],
    projects,
    canShare: false,
    defaultSort: 'created',
    viewParams: viewParamsOf,
    filters,
  }

  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }

  const issues: Issue[] = query.data?.pages.flatMap((page: IssuePage): Issue[] => page.issues) ?? []

  return (
    <Box className={classes['mineBody']}>
      <MyTicketsToolbar scope={scope} />
      {query.data === undefined ? (
        <TableSkeleton />
      ) : (
        <>
          <Box
            className={query.isPlaceholderData ? classes['busy'] : undefined}
            aria-busy={query.isPlaceholderData}
          >
            <TicketsTable
              issues={issues}
              projects={projects}
              caption={t('mine.caption')}
              empty={{
                title: t(`mine.empty.${view}.title`),
                text: t(`mine.empty.${view}.text`),
              }}
              filtered={filters.active}
              onClear={filters.clear}
            />
          </Box>
          <TicketsMore
            count={issues.length}
            hasNext={query.hasNextPage}
            loading={query.isFetchingNextPage}
            onMore={(): void => void query.fetchNextPage()}
          />
        </>
      )}
    </Box>
  )
}
