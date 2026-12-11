// -- Imports bibliothèques --
import { useEffect, useRef, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarWeekRow } from '@/components/ui/organisms/calendar/CalendarWeekRow'
import { useCalendarContext } from '@/components/ui/organisms/calendar/calendarContext'
import { keyTarget } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import type {
  CalendarDay,
  CalendarGridProps,
  CalendarWeek,
} from '@/components/ui/organisms/types/calendar.types'
import { formatWeekday } from '@/utils/calendarDate.utils'

/**
 * La grille du calendrier (`role="grid"`) : une rangée d'en-têtes de colonnes (les jours), puis une rangée par
 * semaine. Une seule journée est atteignable à la tabulation ; les flèches, Début, Fin, Page précédente et Page
 * suivante déplacent le focus de jour en jour par `onNavigate`, qui change de période quand il sort de la grille. Les éléments
 * de la journée active suivent sa cellule dans l'ordre de tabulation.
 */
export const CalendarGrid = ({
  label,
  headingId,
  weeks,
  byDay,
  spans,
  bands,
  markers,
  compact,
  selected,
  onSelect,
  onNavigate,
  focusDate,
  onFocused,
}: CalendarGridProps): ReactElement => {
  const { t } = useTranslation()
  const { view } = useCalendarContext()
  const gridRef = useRef<HTMLDivElement>(null)

  // Le focus suit le clavier une fois la cellule rendue, y compris après un changement de période.
  useEffect((): void => {
    if (focusDate === null) {
      return
    }
    const cell: HTMLElement | null =
      gridRef.current?.querySelector<HTMLElement>(`[data-date="${focusDate}"]`) ?? null
    if (cell !== null) {
      cell.focus()
      onFocused()
    }
  }, [focusDate, weeks, onFocused])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target: HTMLElement = event.target as HTMLElement
    if (target.getAttribute('role') !== 'gridcell') {
      return
    }
    if (compact && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onSelect(selected)

      return
    }
    const next: string | null = keyTarget(selected, event.key, view)
    if (next === null) {
      return
    }
    event.preventDefault()
    onNavigate(next)
  }

  return (
    <Box
      ref={gridRef}
      role="grid"
      tabIndex={-1}
      aria-label={label}
      aria-describedby={headingId}
      className={classes['grid']}
      data-view={view}
      data-compact={compact ? '' : undefined}
      onKeyDown={onKeyDown}
    >
      <Box
        role="row"
        className={classes['headRow']}
      >
        <Box
          role="columnheader"
          className={classes['weekNumber']}
        >
          <span aria-hidden="true">{t('calendar.weekShort')}</span>
          <span className="jl-sr-only">{t('calendar.week')}</span>
        </Box>
        {(weeks[0]?.days ?? []).map((day: CalendarDay): ReactElement => (
          <Box
            key={day.date}
            role="columnheader"
            className={classes['columnHeader']}
            aria-label={formatWeekday(day.date, 'long')}
          >
            {formatWeekday(day.date, 'short')}
            {view === 'week' && ` ${Number(day.date.slice(8, 10))}`}
          </Box>
        ))}
      </Box>
      {weeks.map((week: CalendarWeek): ReactElement => (
        <CalendarWeekRow
          key={week.days[0]?.date}
          week={week}
          byDay={byDay}
          spans={spans}
          bands={bands}
          markers={markers}
          compact={compact}
          active={selected}
          selected={selected}
          onSelect={onSelect}
        />
      ))}
    </Box>
  )
}
