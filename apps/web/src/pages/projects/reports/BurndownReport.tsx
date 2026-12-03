// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReportMetric } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { LineChart } from '@/components/ui/molecules/charts/LineChart'
import { formatDayMonth, formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import type { ChartMarker } from '@/components/ui/molecules/types/chart.types'
import { useBurndownQuery } from '@/hooks/overview/useReportQueries'
import { MetricFilter } from '@/pages/projects/reports/ReportFilters'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportProps } from '@/pages/projects/reports/reports.types'
import { lastValue } from '@/pages/projects/reports/reports.utils'
import type { ProgressDay, ReportsIndex, ScopeChange } from '@/types/overview/reports.types'

/**
 * Burndown d'un sprint : le reste à faire jour par jour contre la droite idéale, la portée, et les changements de
 * portée marqués sur l'axe. Le sprint actif est celui proposé d'abord.
 */
export const BurndownReport = ({ projectId, index }: ReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const started = index.sprints
  const [sprintId, setSprintId] = useState<string | null>(started[0]?.id ?? null)
  const [metric, setMetric] = useState<ReportMetric>('points')
  const query = useBurndownQuery(projectId, sprintId, metric, sprintId !== null)

  if (started.length === 0 || sprintId === null) {
    return (
      <EmptyState
        title={t('reports.burndown.emptyTitle')}
        description={t('reports.burndown.empty')}
      />
    )
  }
  const report = query.data
  const days: ProgressDay[] = report?.days ?? []
  const last: ProgressDay | undefined = lastValue(days)
  const unit: string = t(`reports.unit.${metric}`)
  const added: number = (report?.changes ?? []).reduce(
    (sum: number, change: ScopeChange): number => sum + change.addedWeight,
    0,
  )
  const removed: number = (report?.changes ?? []).reduce(
    (sum: number, change: ScopeChange): number => sum + change.removedWeight,
    0,
  )

  return (
    <Box className={classes['stack']}>
      <Box className={classes['toolbar']}>
        <SelectField
          label={t('reports.burndown.sprint')}
          value={sprintId}
          options={started.map((sprint: ReportsIndex['sprints'][number]): SelectOption => ({
            value: sprint.id,
            label: `${sprint.name} (${t(`reports.sprintState.${sprint.state}`)})`,
          }))}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setSprintId(event.currentTarget.value)
          }
        />
        <MetricFilter
          value={metric}
          onChange={setMetric}
        />
      </Box>
      <ReportState
        loading={query.isPending}
        failed={query.isError}
        onRetry={(): void => void query.refetch()}
      />
      {report !== undefined && (
        <>
          <Box className={classes['tiles']}>
            <StatTile
              label={t('reports.burndown.committed')}
              value={formatNumber(report.committed)}
              hint={unit}
            />
            <StatTile
              label={t('reports.burndown.done')}
              value={formatNumber(last?.done ?? 0)}
              hint={unit}
              tone="ok"
            />
            <StatTile
              label={t('reports.burndown.remaining')}
              value={formatNumber(last?.remaining ?? 0)}
              hint={unit}
            />
            <StatTile
              label={t('reports.burndown.added')}
              value={formatNumber(added)}
              hint={unit}
              tone={added > 0 ? 'warn' : undefined}
            />
            <StatTile
              label={t('reports.burndown.removed')}
              value={formatNumber(removed)}
              hint={unit}
            />
          </Box>
          <Box className={classes['panel']}>
            <LineChart
              title={t('reports.burndown.title', { name: report.sprint.name })}
              description={t('reports.burndown.description', { unit })}
              categories={report.days.map((day: ProgressDay): string => day.date)}
              formatCategory={formatDayMonth}
              xLabel={t('reports.axis.day')}
              yLabel={unit}
              series={[
                {
                  key: 'remaining',
                  label: t('reports.burndown.seriesRemaining'),
                  values: report.days.map((day: ProgressDay): number | null => day.remaining),
                },
                {
                  key: 'ideal',
                  label: t('reports.burndown.seriesIdeal'),
                  values: report.days.map((day: ProgressDay): number | null => day.ideal),
                  dashed: true,
                },
                {
                  key: 'scope',
                  label: t('reports.burndown.seriesScope'),
                  values: report.days.map((day: ProgressDay): number | null => day.scope),
                },
              ]}
              markers={report.changes
                .map((change: ScopeChange): ChartMarker => ({
                  index: report.days.findIndex(
                    (day: ProgressDay): boolean => day.date === change.date,
                  ),
                  label: t('reports.burndown.change', {
                    added: change.added,
                    removed: change.removed,
                    estimate: formatNumber(change.estimate),
                  }),
                }))
                .filter((marker: ChartMarker): boolean => marker.index >= 0)}
            />
          </Box>
          <p className={classes['note']}>{t('reports.burndown.rules')}</p>
          {report.truncated && <InlineAlert tone="warn">{t('reports.truncated')}</InlineAlert>}
        </>
      )}
    </Box>
  )
}
