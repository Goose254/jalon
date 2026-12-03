// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ReportMetric } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { Card } from '@/components/ui/molecules/cards/Card'
import { LineChart } from '@/components/ui/molecules/charts/LineChart'
import { formatDayMonth, formatNumber } from '@/components/ui/molecules/charts/chart.utils'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useVersionReportQuery } from '@/hooks/overview/useReportQueries'
import { MetricFilter } from '@/pages/projects/reports/ReportFilters'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { ReportProps } from '@/pages/projects/reports/reports.types'
import { lastValue } from '@/pages/projects/reports/reports.utils'
import { ticketPath } from '@/router/constants'
import type { ProgressDay, ReportsIndex, VersionReport } from '@/types/overview/reports.types'

/**
 * Avancement d'une version dans le temps : ce qu'elle contient, ce qui est terminé, ce qui reste, jour par jour, et la
 * liste des tickets qui restent.
 */
export const VersionProgressReport = ({ projectId, index }: ReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const [versionId, setVersionId] = useState<string | null>(index.versions[0]?.id ?? null)
  const [metric, setMetric] = useState<ReportMetric>('points')
  const query = useVersionReportQuery(projectId, versionId, metric)

  if (index.versions.length === 0 || versionId === null) {
    return (
      <EmptyState
        title={t('reports.version.emptyTitle')}
        description={t('reports.version.empty')}
      />
    )
  }
  const report: VersionReport | undefined = query.data
  const last: ProgressDay | undefined = lastValue(report?.days ?? [])
  const unit: string = t(`reports.unit.${metric}`)

  return (
    <Box className={classes['stack']}>
      <Box className={classes['toolbar']}>
        <SelectField
          label={t('reports.version.select')}
          value={versionId}
          options={index.versions.map(
            (version: ReportsIndex['versions'][number]): SelectOption => ({
              value: version.id,
              label: `${version.name} (${t(`reports.versionState.${version.state}`)})`,
            }),
          )}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setVersionId(event.currentTarget.value)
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
              label={t('reports.version.scope')}
              value={formatNumber(last?.scope ?? 0)}
              hint={unit}
            />
            <StatTile
              label={t('reports.version.done')}
              value={formatNumber(last?.done ?? 0)}
              hint={unit}
              tone="ok"
            />
            <StatTile
              label={t('reports.version.remaining')}
              value={formatNumber(last?.remaining ?? 0)}
              hint={unit}
            />
            <StatTile
              label={t('reports.version.remainingIssues')}
              value={formatNumber(report.remainingTotal)}
              hint={t('reports.unit.issues')}
            />
          </Box>
          <Box className={classes['panel']}>
            <LineChart
              title={t('reports.version.title', { name: report.version.name })}
              description={t('reports.version.description', { unit })}
              categories={report.days.map((day: ProgressDay): string => day.date)}
              formatCategory={formatDayMonth}
              xLabel={t('reports.axis.day')}
              yLabel={unit}
              series={[
                {
                  key: 'scope',
                  label: t('reports.version.scope'),
                  values: report.days.map((day: ProgressDay): number | null => day.scope),
                },
                {
                  key: 'done',
                  label: t('reports.version.done'),
                  values: report.days.map((day: ProgressDay): number | null => day.done),
                },
                {
                  key: 'remaining',
                  label: t('reports.version.remaining'),
                  values: report.days.map((day: ProgressDay): number | null => day.remaining),
                },
              ]}
            />
          </Box>
          <Card
            title={t('reports.version.remainingTitle', { count: report.remainingTotal })}
            headingLevel={3}
          >
            <Box className={classes['cardBody']}>
              {report.remaining.length === 0 ? (
                <p className={classes['note']}>{t('reports.version.nothingLeft')}</p>
              ) : (
                <ul className={classes['remaining']}>
                  {report.remaining.map(
                    (issue: VersionReport['remaining'][number]): ReactElement => (
                      <li key={issue.key}>
                        <Link to={ticketPath(projectId, issue.number)}>{issue.key}</Link>
                        <span className={classes['remainingTitle']}>{issue.title}</span>
                        <span className={classes['remainingMeta']}>
                          {issue.status}
                          {issue.points !== null &&
                            ` - ${formatNumber(issue.points)} ${t('reports.unit.pointsShort')}`}
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </Box>
          </Card>
          {report.clipped && <InlineAlert tone="info">{t('reports.version.clipped')}</InlineAlert>}
          {report.truncated && <InlineAlert tone="warn">{t('reports.truncated')}</InlineAlert>}
        </>
      )}
    </Box>
  )
}
