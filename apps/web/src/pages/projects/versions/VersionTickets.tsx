// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useVersionIssuesQuery } from '@/hooks/releases/useReleaseQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketsMore } from '@/pages/projects/tickets/list/TicketsMore'
import { TicketsTable } from '@/pages/projects/tickets/list/TicketsTable'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { VersionTicketsProps } from '@/pages/projects/versions/versions.types'
import type { Issue } from '@/types/issues/issues.types'
import type { VersionIssuePage } from '@/types/releases/releases.types'

/** Tickets d'une version dans l'ordre du rang, par pages (« Charger plus »). */
export const VersionTickets = ({ projectId, version }: VersionTicketsProps): ReactElement => {
  const { t } = useTranslation('releases')
  const query = useVersionIssuesQuery(projectId, version.id)
  const issues: Issue[] = (query.data?.pages ?? []).flatMap(
    (page: VersionIssuePage): Issue[] => page.issues,
  )

  return (
    <Box
      component="section"
      className={classes['ticketsSection']}
    >
      <SectionTitle
        level={3}
        className={classes['sectionTitle']}
      >
        {t('versions.page.tickets')}
        {query.data !== undefined && (
          <span className={classes['notesCount']}>
            {t('versions.notes.groupCount', { count: query.data.pages[0]?.total ?? 0 })}
          </span>
        )}
      </SectionTitle>
      <Box>
        {query.isError ? (
          <ProjectFailure
            error={query.error}
            onRetry={(): void => void query.refetch()}
          />
        ) : query.data === undefined ? (
          <TableSkeleton />
        ) : (
          <>
            <TicketsTable
              issues={issues}
              caption={t('versions.page.ticketsCaption', { name: version.name })}
              empty={{
                title: t('versions.page.noTickets'),
                text: t('versions.page.noTicketsText'),
              }}
              filtered={false}
              onClear={(): void => undefined}
            />
            <TicketsMore
              count={issues.length}
              hasNext={query.hasNextPage}
              loading={query.isFetchingNextPage}
              onMore={(): void => void query.fetchNextPage()}
            />
          </>
        )}
      </Box>
    </Box>
  )
}
