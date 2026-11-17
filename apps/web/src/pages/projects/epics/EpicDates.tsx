// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/projects/epics/Epics.module.css'
import type { EpicDatesProps } from '@/pages/projects/epics/epics.types'
import { epicDatesInverted } from '@/pages/projects/epics/epics.utils'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Dates d'un epic : la période, le début seul ou l'échéance seule ; un début après l'échéance est signalé en toutes lettres. */
export const EpicDates = ({ epic }: EpicDatesProps): ReactElement => {
  const { t } = useTranslation('releases')
  const { startDate, dueDate } = epic
  const show = (date: string): string => formatCalendarDate(date, 'medium')

  return (
    <span className={classes['dates']}>
      {startDate !== null && dueDate !== null ? (
        <span>{t('epics.dates.range', { start: show(startDate), end: show(dueDate) })}</span>
      ) : startDate !== null ? (
        <span>{t('epics.dates.from', { start: show(startDate) })}</span>
      ) : dueDate !== null ? (
        <span>{t('epics.dates.due', { date: show(dueDate) })}</span>
      ) : (
        <span className={classes['muted']}>{t('epics.dates.none')}</span>
      )}
      {epicDatesInverted(epic) && (
        <span className={classes['warn']}>
          <Icon name="warn" />
          {t('epics.dates.inverted')}
        </span>
      )}
    </span>
  )
}
