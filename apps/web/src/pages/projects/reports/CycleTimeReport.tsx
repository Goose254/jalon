// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { BarChart } from '@/components/ui/molecules/charts/BarChart'
import { ScatterChart } from '@/components/ui/molecules/charts/ScatterChart'
import { formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import type { ScatterPoint } from '@/components/ui/molecules/types/chart.types'
import { useCycleTimeQuery } from '@/hooks/overview/useReportQueries'
import { RangeFields } from '@/pages/projects/reports/ReportFilters'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportProps } from '@/pages/projects/reports/reports.types'
import { defaultRange, validRange } from '@/pages/projects/reports/reports.utils'
import type { CycleBin, CyclePoint, ReportRange } from '@/types/overview/reports.types'
import { formatShortDate } from '@/utils/date.utils'

/** Jours de la période proposée d'abord. */
const DEFAULT_DAYS: number = 90

/**
 * Durée de traitement : de la première entrée en cours à la dernière entrée en terminé, pour les tickets terminés sur la
 * période. Nuage des tickets (date de fin, durée) avec médiane et 85e centile, puis distribution des durées.
 */
export const CycleTimeReport = ({ projectId, index }: ReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const [range, setRange] = useState<ReportRange>(defaultRange(DEFAULT_DAYS))
  const valid: boolean = validRange(range)
  const query = useCycleTimeQuery(projectId, valid ? range : defaultRange(DEFAULT_DAYS))
  const report = query.data

  if (!index.hasIssues) {
    return (
      <EmptyState
        title={t('reports.cycle.emptyTitle')}
        description={t('reports.cycle.empty')}
      />
    )
  }
  const days = (value: number | null): string =>
    value === null ? '-' : t('reports.cycle.days', { count: value, value: formatNumber(value) })

  return (
    <Box className={classes['stack']}>
      <Box className={classes['toolbar']}>
        <RangeFields
          from={range.from}
          to={range.to}
          invalid={!valid}
          onChange={setRange}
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
              label={t('reports.cycle.median')}
              value={days(report.stats.median)}
              tone="info"
            />
            <StatTile
              label={t('reports.cycle.p85')}
              value={days(report.stats.p85)}
              tone="warn"
            />
            <StatTile
              label={t('reports.cycle.count')}
              value={formatNumber(report.stats.count)}
              hint={t('reports.unit.issues')}
            />
            <StatTile
              label={t('reports.cycle.withoutStart')}
              value={formatNumber(report.withoutStart)}
              hint={t('reports.cycle.withoutStartHint')}
            />
          </Box>
          {report.stats.count === 0 ? (
            <InlineAlert tone="info">{t('reports.cycle.notEnough')}</InlineAlert>
          ) : (
            <Box className={classes['charts']}>
              <Box className={classes['panel']}>
                <ScatterChart
                  title={t('reports.cycle.scatterTitle')}
                  description={t('reports.cycle.scatterDescription')}
                  xLabel={t('reports.cycle.finishedOn')}
                  yLabel={t('reports.cycle.axisDays')}
                  formatX={(x: number): string => formatShortDate(new Date(x).toISOString())}
                  points={report.points.map((point: CyclePoint): ScatterPoint => ({
                    key: point.key,
                    label: `${point.key} - ${point.title}`,
                    x: Date.parse(point.finishedAt),
                    y: point.days,
                  }))}
                  references={[
                    { label: t('reports.cycle.median'), value: report.stats.median ?? 0 },
                    { label: t('reports.cycle.p85'), value: report.stats.p85 ?? 0 },
                  ]}
                />
              </Box>
              <Box className={classes['panel']}>
                <BarChart
                  title={t('reports.cycle.histogramTitle')}
                  description={t('reports.cycle.histogramDescription')}
                  xLabel={t('reports.cycle.axisDays')}
                  yLabel={t('reports.unit.issues')}
                  categories={report.distribution.map(
                    (bin: CycleBin): string => `${bin.from}-${bin.to}`,
                  )}
                  formatCategory={(category: string): string => category}
                  series={[
                    {
                      key: 'count',
                      label: t('reports.unit.issues'),
                      values: report.distribution.map((bin: CycleBin): number => bin.count),
                    },
                  ]}
                />
              </Box>
            </Box>
          )}
          <p className={classes['note']}>{t('reports.cycle.rules')}</p>
          {report.truncated && <InlineAlert tone="warn">{t('reports.truncated')}</InlineAlert>}
        </>
      )}
    </Box>
  )
}
