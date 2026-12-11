// -- Imports bibliothèques --
import type { CSSProperties, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import classes from '@/components/ui/organisms/calendar/Calendar.module.css'
import { edgeStyle } from '@/components/ui/organisms/calendar/calendarLayout.utils'
import type { CalendarSpanProps } from '@/components/ui/organisms/types/calendar.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/**
 * Une barre sur plusieurs jours d'une rangée : la période d'un élément (un lien vers lui) ou une bande (un sprint,
 * en texte). Elle se place sur la grille de la rangée par sa colonne, sa longueur et sa ligne ; un bord ouvert dit
 * qu'elle continue sur la rangée voisine.
 */
export const CalendarSpan = ({ draw, tabbable }: CalendarSpanProps): ReactElement | null => {
  const { t } = useTranslation()
  const { segment, item, band } = draw
  const style: CSSProperties = {
    '--cal-col': segment.column,
    '--cal-len': segment.length,
    '--cal-lane': segment.lane,
    ...edgeStyle(item?.edge ?? null),
  } as CSSProperties
  const shared = {
    className: classes['span'],
    style,
    'data-before': segment.continuesBefore ? '' : undefined,
    'data-after': segment.continuesAfter ? '' : undefined,
  }

  if (item !== undefined) {
    return (
      <Link
        to={item.href}
        tabIndex={tabbable ? 0 : -1}
        data-kind="item"
        data-done={item.done ? '' : undefined}
        data-overdue={item.overdue ? '' : undefined}
        data-edge={item.edge === null ? undefined : ''}
        title={`${item.label} ${item.title} (${item.statusLabel})`}
        {...shared}
      >
        <span className={classes['chipKey']}>{item.label}</span>
        <span className={classes['chipTitle']}>{item.title}</span>
        <span className="jl-sr-only">
          {t('calendar.period', {
            from: formatCalendarDate(item.start ?? item.date, 'long'),
            to: formatCalendarDate(item.date, 'long'),
          })}
          {`, ${item.statusLabel}`}
          {item.done ? `, ${t('calendar.done')}` : ''}
          {item.overdue ? `, ${t('calendar.overdue')}` : ''}
        </span>
      </Link>
    )
  }
  if (band === undefined) {
    return null
  }

  return (
    <span
      data-kind="band"
      {...shared}
    >
      <span className={classes['chipTitle']}>{band.label}</span>
      <span className="jl-sr-only">
        {t('calendar.period', {
          from: formatCalendarDate(band.start, 'long'),
          to: formatCalendarDate(band.end, 'long'),
        })}
      </span>
    </span>
  )
}
