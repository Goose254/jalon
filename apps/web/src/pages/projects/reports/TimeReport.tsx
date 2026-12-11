// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import {
  formatDuration,
  TIME_EXPORT_MAX,
  TIME_REPORT_GROUPS,
  type TimeReportGroup,
} from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatTile } from '@/components/ui/atoms/feedback/StatTile'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useTimeReportQuery } from '@/hooks/time/useTimeReportQuery'
import { RangeFields } from '@/pages/projects/reports/ReportFilters'
import { ReportState } from '@/pages/projects/reports/ReportState'
import classes from '@/pages/projects/reports/Reports.module.css'
import { TimeReportTable } from '@/pages/projects/reports/TimeReportTable'
import type { TimeReportProps } from '@/pages/projects/reports/reports.types'
import { validRange } from '@/pages/projects/reports/reports.utils'
import {
  presetRange,
  TIME_PRESETS,
  type TimePreset,
} from '@/pages/projects/reports/timeReport.utils'
import { reasonOf } from '@/services/api/error.utils'
import { downloadTimeExport } from '@/services/time/time.service'
import type { ReportRange } from '@/types/overview/reports.types'
import { todayDate } from '@/utils/calendarDate.utils'

/**
 * Rapport « Temps » : le temps saisi sur une période, regroupé par personne, ticket, epic ou semaine. Sans le droit de
 * voir le temps de chacun, il ne compte que celui de la personne, et le dit ; l'export CSV n'est proposé qu'avec ce droit.
 */
export const TimeReport = ({ project }: TimeReportProps): ReactElement => {
  const { t } = useTranslation('overview')
  const today: string = todayDate()
  const [preset, setPreset] = useState<TimePreset>('thisWeek')
  const [custom, setCustom] = useState<ReportRange>(presetRange('thisWeek', today))
  const [group, setGroup] = useState<TimeReportGroup>('person')
  const [failure, setFailure] = useState<Error | null>(null)
  const range: ReportRange = preset === 'custom' ? custom : presetRange(preset, today)
  const valid: boolean = validRange(range)
  const query = useTimeReportQuery(project.id, range, group, valid)
  const report = query.data
  const canExport: boolean = project.permissions.includes('project.time.report')

  return (
    <Box className={classes['stack']}>
      <Box className={classes['toolbar']}>
        <SelectField
          label={t('reports.time.preset')}
          value={preset}
          options={TIME_PRESETS.map((value: TimePreset): SelectOption => ({
            value,
            label: t(`reports.time.presets.${value}`),
          }))}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void => {
            const next: TimePreset = event.currentTarget.value as TimePreset
            if (next === 'custom') {
              setCustom(range)
            }
            setPreset(next)
          }}
        />
        {preset === 'custom' && (
          <RangeFields
            from={custom.from}
            to={custom.to}
            invalid={!valid}
            onChange={setCustom}
          />
        )}
        <Box className="jl-field-row-end">
          <SegmentedFilter
            label={t('reports.time.group')}
            value={group}
            options={TIME_REPORT_GROUPS.map((value: TimeReportGroup): SegmentedFilterOption => ({
              value,
              label: t(`reports.time.groups.${value}`),
            }))}
            onChange={(next: string): void => setGroup(next as TimeReportGroup)}
          />
        </Box>
        {canExport && (
          <Box className="jl-field-row-end">
            <SecondaryButton
              disabled={!valid}
              onClick={(): void => {
                setFailure(null)
                void downloadTimeExport(project.id, range).catch((error: unknown): void =>
                  setFailure(error instanceof Error ? error : new Error('export')),
                )
              }}
            >
              {t('reports.time.export')}
            </SecondaryButton>
          </Box>
        )}
      </Box>
      {failure !== null && (
        <InlineAlert tone="danger">
          {reasonOf(failure) === 'export_too_large'
            ? t('reports.time.exportTooLarge', { max: TIME_EXPORT_MAX })
            : t('reports.time.exportFailed')}
        </InlineAlert>
      )}
      {report?.scope === 'own' && <p className={classes['note']}>{t('reports.time.ownOnly')}</p>}
      <ReportState
        loading={valid && query.isPending}
        failed={valid && query.isError}
        onRetry={(): void => void query.refetch()}
      />
      {valid && report !== undefined && (
        <>
          <Box className={classes['tiles']}>
            <StatTile
              label={t('reports.time.total')}
              value={formatDuration(report.totalMinutes)}
              tone="info"
            />
            <StatTile
              label={t('reports.time.rows')}
              value={String(report.rows.length)}
            />
          </Box>
          {report.rows.length === 0 ? (
            <EmptyState
              title={t('reports.time.emptyTitle')}
              description={t('reports.time.empty')}
            />
          ) : (
            <TimeReportTable
              projectId={project.id}
              report={report}
            />
          )}
        </>
      )}
    </Box>
  )
}
