// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDroppable } from '@dnd-kit/core'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarItemChip } from '@/components/ui/organisms/calendar/CalendarItemChip'
import { CalendarOverflow } from '@/components/ui/organisms/calendar/CalendarOverflow'
import { CalendarSpan } from '@/components/ui/organisms/calendar/CalendarSpan'
import { useCalendarContext } from '@/components/ui/organisms/calendar/calendarContext'
import { MONTH_VISIBLE } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import type {
  CalendarDayCellProps,
  CalendarItem,
  CalendarMarker,
  CalendarSpanDraw,
} from '@/components/ui/organisms/types/calendar.types'
import { formatFullDate } from '@/utils/calendarDate.utils'
import { capitalizeFirst } from '@/utils/date.utils'

/**
 * Une journée de la grille : son numéro (aujourd'hui cerclé et nommé), ses repères, les barres qui y commencent et ses
 * éléments, trois au plus en mois puis « + n autres ». Son nom accessible donne la date complète et le nombre
 * d'éléments. Sur un téléphone, elle ne montre qu'un compte et se choisit d'un toucher. C'est une cible de dépôt.
 */
export const CalendarDayCell = ({
  day,
  items,
  segments,
  markers,
  count,
  compact,
  active,
  selected,
  onSelect,
}: CalendarDayCellProps): ReactElement => {
  const { t } = useTranslation()
  const { today, view, countLabel } = useCalendarContext()
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day.date}`, data: { date: day.date } })
  const isToday: boolean = day.date === today
  const limit: number = view === 'month' ? MONTH_VISIBLE : items.length
  const visible: readonly CalendarItem[] = items.length > limit ? items.slice(0, limit) : items
  const hidden: number = items.length - visible.length
  const name: string = [
    capitalizeFirst(formatFullDate(day.date)),
    isToday ? t('calendar.today') : null,
    countLabel(count),
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <Box
      ref={setNodeRef}
      role="gridcell"
      tabIndex={active ? 0 : -1}
      aria-label={name}
      aria-selected={compact ? selected : undefined}
      data-date={day.date}
      data-outside={day.inPeriod ? undefined : ''}
      data-today={isToday ? '' : undefined}
      data-over={isOver ? '' : undefined}
      data-selected={compact && selected ? '' : undefined}
      className={classes['cell']}
      onFocus={(): void => onSelect(day.date)}
    >
      <span
        className={classes['dayNumber']}
        aria-hidden="true"
      >
        {Number(day.date.slice(8, 10))}
      </span>
      {compact ? (
        count > 0 && (
          <span
            className={classes['count']}
            aria-hidden="true"
          >
            {count}
          </span>
        )
      ) : (
        <>
          {segments.map((draw: CalendarSpanDraw): ReactElement => (
            <CalendarSpan
              key={draw.segment.id}
              draw={draw}
              tabbable={active}
            />
          ))}
          <Box className={classes['items']}>
            {markers.map((marker: CalendarMarker): ReactElement =>
              marker.href === undefined ? (
                <span
                  key={marker.id}
                  className={classes['marker']}
                  title={marker.label}
                >
                  <Icon name="star" />
                  <span className={classes['markerText']}>{marker.label}</span>
                </span>
              ) : (
                <Link
                  key={marker.id}
                  to={marker.href}
                  className={classes['marker']}
                  tabIndex={active ? 0 : -1}
                  title={marker.label}
                >
                  <Icon name="star" />
                  <span className={classes['markerText']}>{marker.label}</span>
                </Link>
              ),
            )}
            {visible.map((item: CalendarItem): ReactElement => (
              <CalendarItemChip
                key={item.id}
                item={item}
                tabbable={active}
                dragId={`item:${item.id}`}
              />
            ))}
            {hidden > 0 && (
              <CalendarOverflow
                date={day.date}
                items={items}
                hidden={hidden}
                tabbable={active}
              />
            )}
          </Box>
        </>
      )}
    </Box>
  )
}
