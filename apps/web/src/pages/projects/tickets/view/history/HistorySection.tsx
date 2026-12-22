// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { TIME_ESTIMATE_FIELD, TIME_LOG_FIELD } from '@jalon/shared'
import { Box } from '@mantine/core'
import type { TFunction } from 'i18next'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useHistoryQuery } from '@/hooks/issues/useIssueQueries'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AutomaticMove } from '@/pages/projects/tickets/view/history/AutomaticMove'
import { automationSourceOf } from '@/pages/projects/tickets/view/history/automation.utils'
import { describeChange } from '@/pages/projects/tickets/view/history/historyText'
import type { HistoryLine, TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { HistoryChange, HistoryPage } from '@/types/issues/issues.types'
import { formatDateTime, formatRelative } from '@/utils/date.utils'

/** Nom du statut atteint par un changement de statut, vide quand la valeur d'après n'en porte pas. */
const statusNameOf = (change: HistoryChange): string => {
  const after: unknown = change.after

  return typeof after === 'object' &&
    after !== null &&
    'name' in after &&
    typeof after.name === 'string'
    ? after.name
    : ''
}

/** Ce qui a changé le ticket quand ce n'est pas une personne : la règle ou la récurrence, nommée. */
const automaticActor = (t: TFunction<'tickets'>, { origin }: HistoryChange): string =>
  origin?.kind === 'rule'
    ? t('history.ruleActor', { name: origin.rule.name })
    : origin?.kind === 'recurrence'
      ? t('history.recurrenceActor', { name: origin.recurrence.name })
      : t('history.unknownActor')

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
      <LoadingState
        variant="section"
        label={t('history.loading')}
      />
    )
  }
  // Un projet qui ne suit plus le temps n'en montre rien, pas même dans l'historique.
  const changes: HistoryChange[] = query.data.pages
    .flatMap((page: HistoryPage): HistoryChange[] => page.changes)
    .filter(
      (change: HistoryChange): boolean =>
        project.timeTrackingEnabled ||
        (change.field !== TIME_LOG_FIELD && change.field !== TIME_ESTIMATE_FIELD),
    )

  return (
    <Box className={classes['stack']}>
      {changes.length === 0 ? (
        <p className={classes['empty']}>{t('history.none')}</p>
      ) : (
        <ol className={classes['historyList']}>
          {changes.map((change: HistoryChange): ReactElement => {
            const line: HistoryLine = describeChange(t, change, fields)
            const automatic = automationSourceOf(change)

            return (
              <li
                key={change.id}
                className={classes['historyItem']}
              >
                {automatic === null && line.system === true ? (
                  <span>{line.summary}</span>
                ) : automatic === null ? (
                  <span>
                    <strong>
                      {change.actor === null ? (
                        automaticActor(t, change)
                      ) : (
                        <ActorName
                          id={change.actor.id}
                          avatar={change.actor.avatar}
                          name={change.actor.displayName}
                          kind={change.actor.kind}
                        />
                      )}
                    </strong>{' '}
                    {line.summary}
                    {change.origin?.kind === 'mail' && (
                      <>
                        {' '}
                        <StatusBadge tone="outline">{t('history.viaMail')}</StatusBadge>
                      </>
                    )}
                  </span>
                ) : (
                  <AutomaticMove
                    source={automatic}
                    status={statusNameOf(change)}
                  />
                )}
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
