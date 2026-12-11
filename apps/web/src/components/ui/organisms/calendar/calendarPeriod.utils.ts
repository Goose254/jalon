// -- Imports internes --
import type {
  WeekTitleValues,
  CalendarDay,
  CalendarPeriod,
  CalendarViewMode,
  CalendarWeek,
} from '@/components/ui/organisms/types/calendar.types'
import {
  addDays,
  addMonths,
  daysBetween,
  formatCalendarDate,
  formatMonthYear,
  isCalendarDate,
  startOfMonth,
  toDayNumber,
} from '@/utils/calendarDate.utils'
import { capitalizeFirst } from '@/utils/date.utils'

/** Paramètre d'adresse du mois affiché, `AAAA-MM`. */
export const MONTH_PARAM: string = 'mois'

/** Paramètre d'adresse de la semaine affichée, `AAAA-Www`. */
export const WEEK_PARAM: string = 'semaine'

const MONTH_PATTERN: RegExp = /^(\d{4})-(0[1-9]|1[0-2])$/
const WEEK_PATTERN: RegExp = /^(\d{4})-W(\d{2})$/

const pad = (value: number, width: number): string => String(value).padStart(width, '0')

/** Rang du jour dans la semaine, du lundi (0) au dimanche (6) : la semaine commence le lundi. */
export const weekdayOf = (date: string): number => (((toDayNumber(date) + 3) % 7) + 7) % 7

/** Lundi de la semaine de la date. */
export const startOfWeek = (date: string): string => addDays(date, -weekdayOf(date))

/** Semaine ISO de la date : l'année et le numéro sont ceux de son jeudi. */
export const isoWeekOf = (date: string): { year: number; week: number } => {
  const thursday: string = addDays(startOfWeek(date), 3)
  const year: number = Number(thursday.slice(0, 4))

  return { year, week: Math.floor(daysBetween(`${pad(year, 4)}-01-01`, thursday) / 7) + 1 }
}

/** Nombre de semaines ISO de l'année : 53 quand le 28 décembre tombe en semaine 53. */
export const weeksInYear = (year: number): number => isoWeekOf(`${pad(year, 4)}-12-28`).week

/** Lundi d'une semaine ISO : la semaine 1 est celle du 4 janvier. */
export const mondayOfWeek = (year: number, week: number): string =>
  addDays(startOfWeek(`${pad(year, 4)}-01-04`), (week - 1) * 7)

/** Écriture `AAAA-Www` de la semaine de la date. */
export const weekKeyOf = (date: string): string => {
  const { year, week } = isoWeekOf(date)

  return `${pad(year, 4)}-W${pad(week, 2)}`
}

/** Période d'une vue qui contient la date. */
export const periodOf = (view: CalendarViewMode, date: string): CalendarPeriod =>
  view === 'month' ? { view, month: date.slice(0, 7) } : { view, week: weekKeyOf(date) }

/** Premier jour de la période : le 1er du mois, ou le lundi de la semaine. */
export const anchorOf = (period: CalendarPeriod): string => {
  if (period.view === 'month') {
    return `${period.month}-01`
  }
  const match: RegExpExecArray | null = WEEK_PATTERN.exec(period.week)

  return mondayOfWeek(Number(match?.[1]), Number(match?.[2]))
}

/**
 * Période de l'adresse : la semaine de `semaine` si elle existe, sinon le mois de `mois`, sinon le mois d'aujourd'hui.
 * Une valeur invalide est ignorée sans erreur.
 */
export const periodFromParams = (params: URLSearchParams, today: string): CalendarPeriod => {
  const week: RegExpExecArray | null = WEEK_PATTERN.exec(params.get(WEEK_PARAM) ?? '')
  if (week !== null) {
    const year: number = Number(week[1])
    const number: number = Number(week[2])
    if (number >= 1 && number <= weeksInYear(year)) {
      return { view: 'week', week: `${week[1]}-W${week[2]}` }
    }
  }
  const month: string = params.get(MONTH_PARAM) ?? ''
  if (MONTH_PATTERN.test(month) && isCalendarDate(`${month}-01`)) {
    return { view: 'month', month }
  }

  return periodOf('month', today)
}

/** Paramètres d'adresse d'une période : l'un est posé, l'autre retiré. */
export const periodParams = (period: CalendarPeriod): Record<string, string | null> =>
  period.view === 'month'
    ? { [MONTH_PARAM]: period.month, [WEEK_PARAM]: null }
    : { [MONTH_PARAM]: null, [WEEK_PARAM]: period.week }

/** La période voisine : `delta` mois ou semaines plus loin. */
export const shiftPeriod = (period: CalendarPeriod, delta: number): CalendarPeriod =>
  period.view === 'month'
    ? periodOf('month', addMonths(anchorOf(period), delta))
    : periodOf('week', addDays(anchorOf(period), delta * 7))

/**
 * Semaines de la grille : en mois, du lundi qui précède ou porte le 1er au dimanche qui suit ou porte le dernier jour
 * (quatre à six rangées), les jours hors du mois marqués ; en semaine, une seule rangée.
 */
export const gridOf = (period: CalendarPeriod): CalendarWeek[] => {
  const anchor: string = anchorOf(period)
  const first: string = startOfWeek(anchor)
  const last: string =
    period.view === 'month' ? addDays(startOfMonth(addMonths(anchor, 1)), -1) : anchor
  const count: number = Math.floor(daysBetween(first, last) / 7) + 1

  return Array.from({ length: count }, (_week: unknown, row: number): CalendarWeek => {
    const monday: string = addDays(first, row * 7)

    return {
      number: isoWeekOf(monday).week,
      days: Array.from({ length: 7 }, (_day: unknown, column: number): CalendarDay => {
        const date: string = addDays(monday, column)

        return {
          date,
          inPeriod: period.view === 'week' || date.slice(0, 7) === anchor.slice(0, 7),
        }
      }),
    }
  })
}

/** Bornes de la grille, comprises : ce que la lecture doit couvrir. */
export const rangeOf = (period: CalendarPeriod): { from: string; to: string } => {
  const weeks: CalendarWeek[] = gridOf(period)

  return {
    from: weeks[0]?.days[0]?.date ?? anchorOf(period),
    to: weeks.at(-1)?.days[6]?.date ?? anchorOf(period),
  }
}

/** Détermine si la date est dans la grille de la période. */
export const gridContains = (period: CalendarPeriod, date: string): boolean => {
  const { from, to } = rangeOf(period)

  return date >= from && date <= to
}

/** Titre de la période : « Décembre 2026 », ou « Semaine 50, du 7 déc. 2026 au 13 déc. 2026 ». */
export const periodTitle = (
  period: CalendarPeriod,
  week: (values: WeekTitleValues) => string,
): string => {
  const anchor: string = anchorOf(period)
  if (period.view === 'month') {
    return capitalizeFirst(formatMonthYear(anchor))
  }

  return week({
    number: isoWeekOf(anchor).week,
    from: formatCalendarDate(anchor, 'medium'),
    to: formatCalendarDate(addDays(anchor, 6), 'medium'),
  })
}
