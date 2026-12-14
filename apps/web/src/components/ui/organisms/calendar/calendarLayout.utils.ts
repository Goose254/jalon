// -- Imports bibliothèques --
import type { CSSProperties } from 'react'

// -- Imports internes --
import { startOfWeek } from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import type {
  CalendarInterval,
  CalendarItem,
  CalendarSegment,
  CalendarViewMode,
  CalendarWeek,
} from '@/components/ui/organisms/types/calendar.types'
import { addDays, addMonths, daysBetween } from '@/utils/calendarDate.utils'
import { compareText } from '@/utils/locale.utils'

/** Un intervalle ramené à une rangée : sa colonne de départ et sa longueur. */
type Placed = { span: CalendarInterval; column: number; length: number }

/** Éléments visibles par jour en mois avant « + n autres ». */
export const MONTH_VISIBLE: number = 3

/** Détermine si l'élément se dessine en barre : un début avant son jour, et les périodes affichées en mois. */
export const isSpan = (item: CalendarItem, view: CalendarViewMode, showPeriods: boolean): boolean =>
  view === 'month' && showPeriods && item.start !== null && item.start < item.date

const byOrder = (a: CalendarItem, b: CalendarItem): number =>
  Number(a.done) - Number(b.done) || compareText(a.label, b.label, { numeric: true })

/** Éléments posés sur leur jour, les terminés en dernier ; ceux qui se dessinent en barres n'y sont pas. */
export const placeByDay = (
  items: readonly CalendarItem[],
  view: CalendarViewMode,
  showPeriods: boolean,
): Map<string, CalendarItem[]> => {
  const days: Map<string, CalendarItem[]> = new Map()
  for (const item of items) {
    if (isSpan(item, view, showPeriods)) {
      continue
    }
    days.set(item.date, [...(days.get(item.date) ?? []), item])
  }
  for (const list of days.values()) {
    list.sort(byOrder)
  }

  return days
}

/**
 * Segments des intervalles dans une rangée : chaque intervalle qui la touche y prend la colonne de son premier jour
 * visible, sa longueur, et la première ligne libre (les plus longs d'abord, pour qu'ils restent en haut).
 */
export const segmentsOf = (
  week: CalendarWeek,
  spans: readonly CalendarInterval[],
): CalendarSegment[] => {
  const first: string = week.days[0]?.date ?? ''
  const last: string = week.days[6]?.date ?? ''
  const touching: Placed[] = spans
    .filter((span: CalendarInterval): boolean => span.start <= last && span.end >= first)
    .map((span: CalendarInterval): Placed => {
      const from: string = span.start < first ? first : span.start
      const to: string = span.end > last ? last : span.end

      return { span, column: daysBetween(first, from), length: daysBetween(from, to) + 1 }
    })
    .sort((a: Placed, b: Placed): number => b.length - a.length || a.column - b.column)
  const laneEnds: number[] = []

  return touching.map(({ span, column, length }: Placed): CalendarSegment => {
    let lane: number = laneEnds.findIndex((end: number): boolean => end < column)
    if (lane === -1) {
      lane = laneEnds.length
    }
    laneEnds[lane] = column + length - 1

    return {
      id: span.id,
      column,
      length,
      lane,
      continuesBefore: span.start < first,
      continuesAfter: span.end > last,
    }
  })
}

/**
 * Jour visé par une touche depuis `date` : flèches d'un jour ou d'une semaine, Début et Fin au lundi et au dimanche,
 * Page précédente et suivante d'un mois (d'une semaine en vue semaine). `null` pour une autre touche.
 */
export const keyTarget = (date: string, key: string, view: CalendarViewMode): string | null => {
  switch (key) {
    case 'ArrowLeft':
      return addDays(date, -1)
    case 'ArrowRight':
      return addDays(date, 1)
    case 'ArrowUp':
      return addDays(date, -7)
    case 'ArrowDown':
      return addDays(date, 7)
    case 'Home':
      return startOfWeek(date)
    case 'End':
      return addDays(startOfWeek(date), 6)
    case 'PageUp':
      return view === 'month' ? addMonths(date, -1) : addDays(date, -7)
    case 'PageDown':
      return view === 'month' ? addMonths(date, 1) : addDays(date, 7)
    default:
      return null
  }
}

/** Couleur du liseré d'un epic : le jeton de texte de sa couleur. */
export const edgeStyle = (edge: string | null): CSSProperties | undefined =>
  edge === null ? undefined : ({ '--cal-edge': `var(--jl-${edge}-text)` } as CSSProperties)
