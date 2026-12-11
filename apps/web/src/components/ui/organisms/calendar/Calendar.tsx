// -- Imports bibliothèques --
import { useCallback, useId, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DndContext, DragOverlay, MeasuringStrategy, pointerWithin } from '@dnd-kit/core'
import { Box } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarAgenda } from '@/components/ui/organisms/calendar/CalendarAgenda'
import { CalendarGrid } from '@/components/ui/organisms/calendar/CalendarGrid'
import { CalendarHeader } from '@/components/ui/organisms/calendar/CalendarHeader'
import { CalendarUndatedList } from '@/components/ui/organisms/calendar/CalendarUndatedList'
import { CalendarContext } from '@/components/ui/organisms/calendar/calendarContext'
import { isSpan, placeByDay } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import {
  anchorOf,
  gridContains,
  gridOf,
  periodOf,
} from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import { useCalendarDnd } from '@/components/ui/organisms/calendar/useCalendarDnd'
import type {
  CalendarContextValue,
  CalendarItem,
  CalendarProps,
} from '@/components/ui/organisms/types/calendar.types'
import { PHONE_QUERY } from '@/theme/breakpoints'
import { MOTION_CLASS } from '@/theme/motion'

const NONE: readonly never[] = []

/**
 * Calendrier d'éléments datés, en mois (semaines du lundi au dimanche, jours hors du mois atténués) ou en semaine.
 * Générique : la page lui donne ses éléments, ses bandes et ses repères, garde la période (dans l'adresse) et décide
 * des déplacements. Sur un téléphone, la grille devient compacte (un compte par jour) et la journée choisie se lit
 * en liste dessous ; le glisser-déposer n'y existe pas, l'action « changer la date » le remplace.
 */
export const Calendar = ({
  label,
  period,
  today,
  onPeriodChange,
  items,
  bands = NONE,
  markers = NONE,
  showPeriods = false,
  onShowPeriods,
  onMove,
  onRequestMove,
  undated,
  toolbar,
  countLabel,
  moveLabel,
  announcement,
  busy = false,
}: CalendarProps): ReactElement => {
  const { t } = useTranslation()
  const compact: boolean = useMediaQuery(PHONE_QUERY) === true
  const headingId: string = useId()
  const [selected, setSelected] = useState<string>(today)
  const [focusDate, setFocusDate] = useState<string | null>(null)
  const dnd = useCalendarDnd(onMove)
  const weeks = gridOf(period)
  const periods: boolean = showPeriods && !compact
  const active: string = gridContains(period, selected)
    ? selected
    : gridContains(period, today)
      ? today
      : anchorOf(period)
  const byDay = placeByDay(items, period.view, periods)
  const spans: CalendarItem[] = items.filter((item: CalendarItem): boolean =>
    isSpan(item, period.view, periods),
  )

  const navigate = (date: string): void => {
    setSelected(date)
    setFocusDate(date)
    if (!gridContains(period, date)) {
      onPeriodChange(periodOf(period.view, date))
    }
  }
  const onFocused = useCallback((): void => setFocusDate(null), [])

  const context: CalendarContextValue = {
    today,
    view: period.view,
    showPeriods: periods,
    draggable: onMove !== undefined && !compact,
    countLabel: countLabel ?? ((count: number): string => t('calendar.count', { count })),
    moveLabel: moveLabel ?? t('calendar.move'),
    onRequestMove,
  }

  return (
    <CalendarContext.Provider value={context}>
      <Box
        className={`${classes['calendar']} ${MOTION_CLASS.fade}`}
        aria-busy={busy}
      >
        <CalendarHeader
          period={period}
          today={today}
          headingId={headingId}
          onPeriodChange={onPeriodChange}
          showPeriods={showPeriods}
          onShowPeriods={compact ? undefined : onShowPeriods}
        />
        {toolbar}
        <p
          role="status"
          className="jl-sr-only"
        >
          {announcement}
        </p>
        <DndContext
          sensors={dnd.sensors}
          collisionDetection={pointerWithin}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          accessibility={{
            announcements: dnd.announcements,
            screenReaderInstructions: { draggable: dnd.instructions },
          }}
          onDragStart={dnd.onDragStart}
          onDragEnd={dnd.onDragEnd}
          onDragCancel={dnd.onDragCancel}
        >
          <Box
            className={classes['layout']}
            data-undated={undated === undefined ? undefined : ''}
            data-busy={busy ? '' : undefined}
          >
            <Box className={classes['main']}>
              <CalendarGrid
                label={label}
                headingId={headingId}
                weeks={weeks}
                byDay={byDay}
                spans={spans}
                bands={bands}
                markers={markers}
                compact={compact}
                selected={active}
                onSelect={setSelected}
                onNavigate={navigate}
                focusDate={focusDate}
                onFocused={onFocused}
              />
              {compact && (
                <CalendarAgenda
                  date={active}
                  items={byDay.get(active) ?? NONE}
                  bands={bands}
                  markers={markers}
                />
              )}
            </Box>
            {undated !== undefined && <CalendarUndatedList undated={undated} />}
          </Box>
          <DragOverlay dropAnimation={null}>
            {dnd.held !== null && (
              <span className={classes['dragPreview']}>
                <span className={classes['chipKey']}>{dnd.held.label}</span>
                <span className={classes['chipTitle']}>{dnd.held.title}</span>
              </span>
            )}
          </DragOverlay>
        </DndContext>
      </Box>
    </CalendarContext.Provider>
  )
}
