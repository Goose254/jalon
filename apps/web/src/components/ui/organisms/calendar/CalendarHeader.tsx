// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { IconButton } from '@/components/ui/atoms/buttons/IconButton'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import {
  anchorOf,
  gridContains,
  periodOf,
  periodTitle,
  shiftPeriod,
} from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import type {
  CalendarHeaderProps,
  CalendarViewMode,
  WeekTitleValues,
} from '@/components/ui/organisms/types/calendar.types'

/**
 * En-tête du calendrier : « Aujourd'hui », période précédente et suivante, le titre de la période (une région annoncée,
 * qui dit le changement), puis l'interrupteur des périodes et le choix mois ou semaine.
 */
export const CalendarHeader = ({
  period,
  today,
  headingId,
  onPeriodChange,
  showPeriods = false,
  onShowPeriods,
}: CalendarHeaderProps): ReactElement => {
  const { t } = useTranslation()
  const unit: 'month' | 'week' = period.view

  const switchView = (value: string): void => {
    const view: CalendarViewMode = value === 'week' ? 'week' : 'month'
    // La semaine d'aujourd'hui quand il est affiché, sinon celle du début de la période.
    const pivot: string = gridContains(period, today) ? today : anchorOf(period)
    onPeriodChange(periodOf(view, pivot))
  }

  return (
    <Box className={classes['header']}>
      <Box className={classes['nav']}>
        <DefaultButton onClick={(): void => onPeriodChange(periodOf(period.view, today))}>
          {t('calendar.today')}
        </DefaultButton>
        <IconButton
          label={t(`calendar.previous.${unit}`)}
          onClick={(): void => onPeriodChange(shiftPeriod(period, -1))}
        >
          <Icon
            name="chevR"
            className={classes['flip']}
          />
        </IconButton>
        <IconButton
          label={t(`calendar.next.${unit}`)}
          onClick={(): void => onPeriodChange(shiftPeriod(period, 1))}
        >
          <Icon name="chevR" />
        </IconButton>
        <h3
          id={headingId}
          className={classes['title']}
          aria-live="polite"
          aria-atomic="true"
        >
          {periodTitle(period, (values: WeekTitleValues): string =>
            t('calendar.weekTitle', values),
          )}
        </h3>
      </Box>
      <Box className={classes['options']}>
        {onShowPeriods !== undefined && period.view === 'month' && (
          <SwitchField
            label={t('calendar.showPeriods')}
            checked={showPeriods}
            onChange={onShowPeriods}
          />
        )}
        <SegmentedFilter
          label={t('calendar.view')}
          value={period.view}
          options={[
            { value: 'month', label: t('calendar.month') },
            { value: 'week', label: t('calendar.weekView') },
          ]}
          onChange={switchView}
        />
      </Box>
    </Box>
  )
}
