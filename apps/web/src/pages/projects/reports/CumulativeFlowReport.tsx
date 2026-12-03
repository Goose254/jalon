// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { FLOW_GROUPS, type FlowGroup } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { StackedAreaChart } from '@/components/ui/molecules/charts/StackedAreaChart'
import { formatDayMonth, formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { ChartSeries } from '@/components/ui/molecules/types/chart.types'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useCumulativeFlowQuery } from '@/hooks/overview/useReportQueries'
import { RangeFields } from '@/pages/projects/reports/ReportFilters'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportProps } from '@/pages/projects/reports/reports.types'
import { defaultRange, validRange } from '@/pages/projects/reports/reports.utils'
import type { FlowDay, FlowSeries, ReportRange } from '@/types/overview/reports.types'

/** Jours de la période proposée d'abord. */
const DEFAULT_DAYS: number = 30

/**
 * Flux cumulé : le nombre de tickets de chaque catégorie de statut (ou de chaque statut) à la fin de chaque jour, empilés
 * du terminé en bas au « à faire » en haut. La largeur de chaque bande est le travail dans cet état.
 */
export const CumulativeFlowReport = ({ projectId, index }: ReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const [range, setRange] = useState<ReportRange>(defaultRange(DEFAULT_DAYS))
  const [group, setGroup] = useState<FlowGroup>('category')
  const valid: boolean = validRange(range)
  const categoryLabel = (key: string): string =>
    t(`reports.flow.categories.${key}` as 'reports.flow.categories.todo')
  const query = useCumulativeFlowQuery(projectId, valid ? range : defaultRange(DEFAULT_DAYS), group)
  const report = query.data

  if (!index.hasIssues) {
    return (
      <EmptyState
        title={t('reports.flow.emptyTitle')}
        description={t('reports.flow.empty')}
      />
    )
  }
  // Du terminé (en bas) à l'à-faire (en haut) : on inverse l'ordre des statuts.
  const order: number[] = (report?.series ?? [])
    .map((_: FlowSeries, rank: number): number => rank)
    .reverse()
  const last: FlowDay | undefined = report?.days.at(-1)

  return (
    <Box className={classes['stack']}>
      <Box className={classes['toolbar']}>
        <RangeFields
          from={range.from}
          to={range.to}
          invalid={!valid}
          onChange={setRange}
        />
        <SegmentedFilter
          label={t('reports.flow.group')}
          value={group}
          options={FLOW_GROUPS.map((value: FlowGroup): SegmentedFilterOption => ({
            value,
            label: t(`reports.flow.groups.${value}`),
          }))}
          onChange={(next: string): void => setGroup(next as FlowGroup)}
        />
      </Box>
      <ReportState
        loading={valid && query.isPending}
        failed={valid && query.isError}
        onRetry={(): void => void query.refetch()}
      />
      {valid && report !== undefined && (
        <>
          <Box className={classes['tiles']}>
            <StatTile
              label={t('reports.flow.total')}
              value={formatNumber(last?.total ?? 0)}
              hint={t('reports.unit.issues')}
            />
            {order.map((rank: number): ReactElement => (
              <StatTile
                key={report.series[rank]?.key}
                label={
                  group === 'category'
                    ? categoryLabel(report.series[rank]?.key ?? 'todo')
                    : (report.series[rank]?.name ?? '')
                }
                value={formatNumber(last?.counts[rank] ?? 0)}
                hint={t('reports.unit.issues')}
              />
            ))}
          </Box>
          <Box className={classes['panel']}>
            <StackedAreaChart
              title={t('reports.flow.title')}
              description={t('reports.flow.description')}
              categories={report.days.map((day: FlowDay): string => day.date)}
              formatCategory={formatDayMonth}
              xLabel={t('reports.axis.day')}
              yLabel={t('reports.unit.issues')}
              series={order.map((rank: number): ChartSeries => ({
                key: report.series[rank]?.key ?? String(rank),
                label:
                  group === 'category'
                    ? categoryLabel(report.series[rank]?.key ?? 'todo')
                    : (report.series[rank]?.name ?? ''),
                values: report.days.map((day: FlowDay): number => day.counts[rank] ?? 0),
              }))}
            />
          </Box>
          <p className={classes['note']}>{t('reports.flow.rules')}</p>
        </>
      )}
    </Box>
  )
}
