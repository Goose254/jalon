// -- Imports internes --
import { byLocale } from '@/utils/locale.utils'

const DAY_MS: number = 24 * 60 * 60 * 1000

const PATTERN: RegExp = /^(\d{4})-(\d{2})-(\d{2})$/

/** Styles d'affichage d'une date calendaire. */
export type CalendarDateStyle = 'short' | 'medium' | 'long'

const formats: () => Record<CalendarDateStyle, Intl.DateTimeFormat> = byLocale(
  (locale: string): Record<CalendarDateStyle, Intl.DateTimeFormat> => ({
    short: new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    medium: new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }),
    long: new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  }),
)

const monthFormat: () => Intl.DateTimeFormat = byLocale(
  (locale: string): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(locale, {
      month: 'short',
      timeZone: 'UTC',
    }),
)
const fullFormat: () => Intl.DateTimeFormat = byLocale(
  (locale: string): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
)
const weekdayFormat: () => Intl.DateTimeFormat = byLocale(
  (locale: string): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      timeZone: 'UTC',
    }),
)
const weekdayLongFormat: () => Intl.DateTimeFormat = byLocale(
  (locale: string): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      timeZone: 'UTC',
    }),
)
const monthYearFormat: () => Intl.DateTimeFormat = byLocale(
  (locale: string): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
)

/** Instant UTC minuit d'un jour calendaire ; `setUTCFullYear` évite que les années de 0 à 99 passent à 19xx. */
const utcMidnight = (year: number, month: number, day: number): Date => {
  const date: Date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)

  return date
}

const pad = (value: number, width: number): string => String(value).padStart(width, '0')

/**
 * Vrai pour un jour qui existe au calendrier, au format `AAAA-MM-JJ`. Une date calendaire est un jour sans heure
 * ni fuseau : tout ce module la calcule en UTC, jamais en heure locale, pour qu'un changement d'heure ou de
 * fuseau ne déplace aucun jour.
 */
export const isCalendarDate = (value: string): boolean => {
  const match: RegExpExecArray | null = PATTERN.exec(value)
  if (match === null) {
    return false
  }
  const date: Date = utcMidnight(Number(match[1]), Number(match[2]), Number(match[3]))

  return date.toISOString().slice(0, 10) === value
}

/** Nombre de jours entre le 1er janvier 1970 et la date donnée. */
export const toDayNumber = (date: string): number => {
  const match: RegExpExecArray | null = PATTERN.exec(date)
  if (match === null) {
    return Number.NaN
  }

  return Math.round(
    utcMidnight(Number(match[1]), Number(match[2]), Number(match[3])).getTime() / DAY_MS,
  )
}

/** Date `AAAA-MM-JJ` d'un nombre de jours depuis le 1er janvier 1970. */
export const fromDayNumber = (days: number): string =>
  new Date(days * DAY_MS).toISOString().slice(0, 10)

/** Date décalée d'un nombre de jours. */
export const addDays = (date: string, days: number): string =>
  fromDayNumber(toDayNumber(date) + days)

/** Nombre de jours de `from` à `to` : positif quand `to` vient après. */
export const daysBetween = (from: string, to: string): number => toDayNumber(to) - toDayNumber(from)

/** Premier jour du mois de la date. */
export const startOfMonth = (date: string): string => `${date.slice(0, 7)}-01`

/** Même jour, ou le dernier du mois quand il n'existe pas, décalé d'un nombre de mois. */
export const addMonths = (date: string, months: number): string => {
  const match: RegExpExecArray | null = PATTERN.exec(date)
  if (match === null) {
    return date
  }
  const index: number = Number(match[1]) * 12 + (Number(match[2]) - 1) + months
  const year: number = Math.floor(index / 12)
  const month: number = (index % 12) + 1
  const last: number = utcMidnight(year, month + 1, 0).getUTCDate()

  return `${pad(year, 4)}-${pad(month, 2)}-${pad(Math.min(Number(match[3]), last), 2)}`
}

/** Jour d'aujourd'hui tel que la personne le voit sur son calendrier. */
export const todayDate = (now: Date = new Date()): string =>
  `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`

/**
 * Affiche une date calendaire sans la décaler : « 3 mars 2026 » (long), « 3 déc. 2026 » (medium) ou
 * « 03/03/2026 » (short). Un texte qui n'est pas une date est rendu tel quel.
 */
export const formatCalendarDate = (date: string, style: CalendarDateStyle = 'long'): string =>
  isCalendarDate(date) ? formats()[style].format(new Date(toDayNumber(date) * DAY_MS)) : date

/** Mois en lettres abrégées (« nov. ») d'une date calendaire. */
export const formatMonthShort = (date: string): string =>
  isCalendarDate(date) ? monthFormat().format(new Date(toDayNumber(date) * DAY_MS)) : date

/** Mois et année en toutes lettres (« novembre 2026 »). */
export const formatMonthYear = (date: string): string =>
  isCalendarDate(date) ? monthYearFormat().format(new Date(toDayNumber(date) * DAY_MS)) : date

/** Jour de la semaine, le mois et l'année en toutes lettres (« jeudi 10 décembre 2026 »). */
export const formatFullDate = (date: string): string =>
  isCalendarDate(date) ? fullFormat().format(new Date(toDayNumber(date) * DAY_MS)) : date

/** Jour de la semaine d'une date, abrégé (« lun. ») ou en toutes lettres (« lundi »). */
export const formatWeekday = (date: string, style: 'short' | 'long' = 'short'): string =>
  isCalendarDate(date)
    ? (style === 'short' ? weekdayFormat() : weekdayLongFormat()).format(
        new Date(toDayNumber(date) * DAY_MS),
      )
    : date
