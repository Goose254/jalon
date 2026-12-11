// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { CalendarItemChip } from '@/components/ui/organisms/calendar/CalendarItemChip'
import { useCalendarContext } from '@/components/ui/organisms/calendar/calendarContext'
import type {
  CalendarAgendaProps,
  CalendarBand,
  CalendarItem,
  CalendarMarker,
} from '@/components/ui/organisms/types/calendar.types'
import { formatFullDate } from '@/utils/calendarDate.utils'
import { capitalizeFirst } from '@/utils/date.utils'

/**
 * Sur un téléphone, la journée choisie dans la grille compacte, en liste sous elle : les bandes qui la couvrent, ses
 * repères et tous ses éléments, chacun sur sa ligne entière.
 */
export const CalendarAgenda = ({
  date,
  items,
  bands,
  markers,
}: CalendarAgendaProps): ReactElement => {
  const { t } = useTranslation()
  const { countLabel } = useCalendarContext()
  const covering: CalendarBand[] = bands.filter(
    (band: CalendarBand): boolean => band.start <= date && band.end >= date,
  )
  const dayMarkers: CalendarMarker[] = markers.filter(
    (marker: CalendarMarker): boolean => marker.date === date,
  )

  return (
    <Box
      component="section"
      className={classes['agenda']}
      aria-labelledby={`agenda-${date}`}
    >
      <p
        id={`agenda-${date}`}
        className={classes['agendaTitle']}
      >
        {capitalizeFirst(formatFullDate(date))}
        <span className={classes['agendaCount']}>{countLabel(items.length)}</span>
      </p>
      <ul className={classes['list']}>
        {covering.map((band: CalendarBand): ReactElement => (
          <li
            key={band.id}
            className={classes['agendaBand']}
          >
            {band.label}
          </li>
        ))}
        {dayMarkers.map((marker: CalendarMarker): ReactElement => (
          <li key={marker.id}>
            {marker.href === undefined ? (
              <span className={classes['marker']}>
                <Icon name="star" />
                {marker.label}
              </span>
            ) : (
              <Link
                to={marker.href}
                className={classes['marker']}
              >
                <Icon name="star" />
                {marker.label}
              </Link>
            )}
          </li>
        ))}
        {items.map((item: CalendarItem): ReactElement => (
          <li key={item.id}>
            <CalendarItemChip
              item={item}
              tabbable
            />
          </li>
        ))}
      </ul>
      {items.length === 0 && covering.length === 0 && dayMarkers.length === 0 && (
        <p className={classes['note']}>{t('calendar.emptyDay')}</p>
      )}
    </Box>
  )
}
