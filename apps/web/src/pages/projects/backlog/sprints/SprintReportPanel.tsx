// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useSprintReportQuery } from '@/hooks/planning/usePlanningQueries'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type {
  SprintReportPanelProps,
  TallyName,
} from '@/pages/projects/backlog/sprints/sprints.types'
import { PlanningError } from '@/pages/projects/planning/PlanningError'
import type { SprintReport, SprintReportIssue, SprintTally } from '@/types/planning/sprints.types'
import { formatLongDate } from '@/utils/date.utils'

const TALLIES: readonly TallyName[] = ['committed', 'completed', 'carriedOver', 'added', 'removed']

/** Rapport d'un sprint clos : engagé, terminé, reporté, ajouté et retiré en cours de route, puis la liste des tickets. */
export const SprintReportPanel = ({
  projectId,
  sprint,
  onClose,
}: SprintReportPanelProps): ReactElement => {
  const { t } = useTranslation('planning')
  const query = useSprintReportQuery(projectId, sprint?.id ?? null)
  const report: SprintReport | undefined = query.data

  const columns: DataTableColumn<SprintReportIssue>[] = [
    {
      key: 'key',
      header: t('sprints.report.columns.key'),
      render: (row: SprintReportIssue): string => row.key,
      nowrap: true,
    },
    {
      key: 'title',
      header: t('sprints.report.columns.title'),
      render: (row: SprintReportIssue): string => row.title,
    },
    {
      key: 'points',
      header: t('sprints.report.columns.points'),
      render: (row: SprintReportIssue): string | number => row.points ?? '',
      align: 'right',
    },
    {
      key: 'state',
      header: t('sprints.report.columns.state'),
      render: (row: SprintReportIssue): ReactElement => (
        <>
          {row.done ? (
            <StatusBadge tone="ok">{t('sprints.report.state.done')}</StatusBadge>
          ) : row.present ? (
            <StatusBadge tone="warn">{t('sprints.report.state.carried')}</StatusBadge>
          ) : (
            <StatusBadge tone="neutral">{t('sprints.report.state.removed')}</StatusBadge>
          )}
          {!row.committed && ' '}
          {!row.committed && (
            <StatusBadge tone="info">{t('sprints.report.state.added')}</StatusBadge>
          )}
        </>
      ),
      nowrap: true,
    },
  ]

  return (
    <SidePanel
      opened={sprint !== null}
      onClose={onClose}
      title={t('sprints.report.title', { name: sprint?.name ?? '' })}
    >
      <Box className={classes['dialogBody']}>
        {sprint?.startDate != null && sprint.endDate != null && (
          <p className={classes['hint']}>
            {t('backlog.group.dates', {
              start: formatLongDate(sprint.startDate),
              end: formatLongDate(sprint.endDate),
            })}
          </p>
        )}
        {query.isError && <PlanningError error={query.error} />}
        {query.isPending && sprint !== null && (
          <LoadingState
            variant="section"
            label={t('sprints.report.loading')}
          />
        )}
        {report !== undefined && (
          <>
            <dl className={classes['tally']}>
              {TALLIES.map((name: TallyName): ReactElement => {
                const tally: SprintTally = report[name]

                return (
                  <Box
                    key={name}
                    className={classes['tallyItem']}
                  >
                    <dt>{t(`sprints.report.tally.${name}`)}</dt>
                    <dd>
                      {t('sprints.report.tickets', { count: tally.issues })}
                      <span className={classes['tallyPoints']}>
                        {t('sprints.report.points', { count: tally.points })}
                      </span>
                    </dd>
                  </Box>
                )
              })}
            </dl>
            <DataTable
              caption={t('sprints.report.caption')}
              density="compact"
              columns={columns}
              rows={report.issues}
              getRowKey={(row: SprintReportIssue): string => `${row.key}-${row.committed}`}
            />
            {report.beyond > 0 && (
              <p className={classes['hint']}>
                {t('sprints.report.beyond', { count: report.beyond })}
              </p>
            )}
          </>
        )}
      </Box>
    </SidePanel>
  )
}
