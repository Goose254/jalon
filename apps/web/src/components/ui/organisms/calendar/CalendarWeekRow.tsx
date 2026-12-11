// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarDayCell } from '@/components/ui/organisms/calendar/CalendarDayCell'
import { segmentsOf } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import type {
  CalendarBand,
  CalendarDay,
  CalendarInterval,
  CalendarItem,
  CalendarMarker,
  CalendarSegment,
  CalendarSpanDraw,
  CalendarWeekRowProps,
} from '@/components/ui/organisms/types/calendar.types'

const NO_ITEMS: readonly CalendarItem[] = []

/**
 * Une semaine de la grille : l'en-tête de rangée (numéro de semaine ISO) et sept journées. Les barres (bandes puis
 * périodes) se rangent en lignes au-dessus des éléments ; chacune vit dans la cellule de son premier jour visible et
 * s'étend en largeur sur les suivantes.
 */
export const CalendarWeekRow = ({
  week,
  byDay,
  spans,
  bands,
  markers,
  compact,
  active,
  selected,
  onSelect,
}: CalendarWeekRowProps): ReactElement => {
  const { t } = useTranslation()
  const bandSegments: CalendarSegment[] = compact ? [] : segmentsOf(week, bands)
  const bandLanes: number =
    Math.max(-1, ...bandSegments.map((s: CalendarSegment): number => s.lane)) + 1
  const itemSegments: CalendarSegment[] = compact
    ? []
    : segmentsOf(
        week,
        spans.map((item: CalendarItem): CalendarInterval => ({
          id: item.id,
          start: item.start ?? item.date,
          end: item.date,
        })),
      )
  const draws: CalendarSpanDraw[] = [
    ...bandSegments.map((segment: CalendarSegment): CalendarSpanDraw => ({
      segment,
      band: bands.find((band: CalendarBand): boolean => band.id === segment.id),
    })),
    ...itemSegments.map((segment: CalendarSegment): CalendarSpanDraw => ({
      segment: { ...segment, lane: segment.lane + bandLanes },
      item: spans.find((item: CalendarItem): boolean => item.id === segment.id),
    })),
  ]
  const lanes: number =
    Math.max(-1, ...draws.map((draw: CalendarSpanDraw): number => draw.segment.lane)) + 1

  return (
    <Box
      role="row"
      className={classes['week']}
      style={{ '--cal-lanes': lanes } as CSSProperties}
    >
      <Box
        role="rowheader"
        className={classes['weekNumber']}
        aria-label={t('calendar.weekNumber', { number: week.number })}
      >
        {week.number}
      </Box>
      {week.days.map((day: CalendarDay, column: number): ReactElement => {
        const items: readonly CalendarItem[] = byDay.get(day.date) ?? NO_ITEMS
        const ending: number = spans.filter(
          (item: CalendarItem): boolean => item.date === day.date,
        ).length

        return (
          <CalendarDayCell
            key={day.date}
            day={day}
            items={items}
            segments={draws.filter(
              (draw: CalendarSpanDraw): boolean => draw.segment.column === column,
            )}
            markers={markers.filter((marker: CalendarMarker): boolean => marker.date === day.date)}
            count={items.length + ending}
            compact={compact}
            active={day.date === active}
            selected={day.date === selected}
            onSelect={onSelect}
          />
        )
      })}
    </Box>
  )
}
