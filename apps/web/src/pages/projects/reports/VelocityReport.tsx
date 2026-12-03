// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { BarChart } from '@/components/ui/molecules/charts/BarChart'
import { formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useVelocityQuery } from '@/hooks/overview/useReportQueries'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportProps } from '@/pages/projects/reports/reports.types'
import type { VelocitySprint } from '@/types/overview/reports.types'

/** Vélocité : l'engagé et le terminé des derniers sprints clos, en points, avec la moyenne. */
export const VelocityReport = ({ projectId }: ReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const query = useVelocityQuery(projectId)
  const report = query.data

  if (report !== undefined && report.sprints.length === 0) {
    return (
      <EmptyState
        title={t('reports.velocity.emptyTitle')}
        description={t('reports.velocity.empty')}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      <ReportState
        loading={query.isPending}
        failed={query.isError}
        onRetry={(): void => void query.refetch()}
      />
      {report !== undefined && report.average !== null && (
        <>
          <Box className={classes['tiles']}>
            <StatTile
              label={t('reports.velocity.averageCompleted')}
              value={formatNumber(report.average.completedPoints)}
              hint={t('reports.velocity.perSprint')}
              tone="ok"
            />
            <StatTile
              label={t('reports.velocity.averageCommitted')}
              value={formatNumber(report.average.committedPoints)}
              hint={t('reports.velocity.perSprint')}
            />
            <StatTile
              label={t('reports.velocity.sprints')}
              value={formatNumber(report.sprints.length)}
            />
          </Box>
          <Box className={classes['panel']}>
            <BarChart
              title={t('reports.velocity.title')}
              description={t('reports.velocity.description')}
              categories={report.sprints.map((sprint: VelocitySprint): string => sprint.name)}
              formatCategory={(name: string): string => name}
              xLabel={t('reports.axis.sprint')}
              yLabel={t('reports.unit.points')}
              series={[
                {
                  key: 'committed',
                  label: t('reports.velocity.committed'),
                  values: report.sprints.map(
                    (sprint: VelocitySprint): number => sprint.committed.points,
                  ),
                },
                {
                  key: 'completed',
                  label: t('reports.velocity.completed'),
                  values: report.sprints.map(
                    (sprint: VelocitySprint): number => sprint.completed.points,
                  ),
                },
              ]}
              references={[
                {
                  label: t('reports.velocity.averageCompleted'),
                  value: report.average.completedPoints,
                },
              ]}
            />
          </Box>
          <p className={classes['note']}>{t('reports.velocity.rules')}</p>
        </>
      )}
    </Box>
  )
}
