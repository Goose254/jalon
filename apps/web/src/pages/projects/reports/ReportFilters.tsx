// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { REPORT_METRICS, type ReportMetric } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import classes from '@/pages/projects/reports/Reports.module.css'
import type { MetricFilterProps, RangeFieldsProps } from '@/pages/projects/reports/reports.types'

/** Choix de la mesure : les points d'histoire ou le nombre de tickets. */
export const MetricFilter = ({ value, onChange }: MetricFilterProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Box className="jl-field-row-end">
      <SegmentedFilter
        label={t('reports.metric.label')}
        value={value}
        options={REPORT_METRICS.map((metric: ReportMetric): SegmentedFilterOption => ({
          value: metric,
          label: t(`reports.metric.${metric}`),
        }))}
        onChange={(next: string): void => onChange(next as ReportMetric)}
      />
    </Box>
  )
}

/** Période d'un rapport : deux dates. Une période inversée ou trop longue est signalée et n'interroge pas l'API. */
export const RangeFields = ({ from, to, onChange, invalid }: RangeFieldsProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <Box className={classes['fields']}>
      <TextField
        size="sm"
        type="date"
        label={t('reports.range.from')}
        value={from}
        error={invalid ? t('reports.range.invalid') : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ from: event.currentTarget.value, to })
        }
      />
      <TextField
        size="sm"
        type="date"
        label={t('reports.range.to')}
        value={to}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange({ from, to: event.currentTarget.value })
        }
      />
    </Box>
  )
}
