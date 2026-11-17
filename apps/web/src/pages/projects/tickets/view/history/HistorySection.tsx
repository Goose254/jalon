// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { useHistoryQuery } from '@/hooks/issues/useIssueQueries'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { describeChange } from '@/pages/projects/tickets/view/history/historyText'
import type { HistoryLine, TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { HistoryChange, HistoryPage } from '@/types/issues/issues.types'
import { formatDateTime, formatRelative } from '@/utils/date.utils'

/** Historique : qui a changé quoi, du plus ancien au plus récent, avant et après pour les champs simples. */
export const HistorySection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, fields } = context
  const query = useHistoryQuery(project.id, issue.number)

  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return (
      <p
        className={classes['empty']}
        role="status"
      >
        {t('history.loading')}
      </p>
    )
  }
  const changes: HistoryChange[] = query.data.pages.flatMap(
    (page: HistoryPage): HistoryChange[] => page.changes,
  )

  return (
    <Box className={classes['stack']}>
      {changes.length === 0 ? (
        <p className={classes['empty']}>{t('history.none')}</p>
      ) : (
        <ol className={classes['historyList']}>
          {changes.map((change: HistoryChange): ReactElement => {
            const line: HistoryLine = describeChange(t, change, fields)

            return (
              <li
                key={change.id}
                className={classes['historyItem']}
              >
                <span>
                  <strong>{change.actor?.displayName ?? t('history.unknownActor')}</strong>{' '}
                  {line.summary}
                </span>
                {line.detail !== undefined && (
                  <span className={classes['historyDetail']}>{line.detail}</span>
                )}
                <time
                  className={classes['commentDate']}
                  dateTime={change.createdAt}
                  title={formatDateTime(change.createdAt)}
                >
                  {formatRelative(change.createdAt)}
                </time>
              </li>
            )
          })}
        </ol>
      )}
      {query.hasNextPage && (
        <SecondaryButton
          loading={query.isFetchingNextPage}
          onClick={(): void => void query.fetchNextPage()}
        >
          {t('history.loadMore')}
        </SecondaryButton>
      )}
    </Box>
  )
}
