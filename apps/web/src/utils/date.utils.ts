// -- Imports internes --
import { byLocale, formatLocale } from '@/utils/locale.utils'

const MINUTE_MS: number = 60 * 1000
const HOUR_MS: number = 60 * MINUTE_MS
const DAY_MS: number = 24 * HOUR_MS
/** Au-delà de ce nombre de jours, une date relative cède la place à la date courte. */
const RELATIVE_DAYS_MAX: number = 7

/** Fuseau par défaut de l'instance ; absent, celui du navigateur. */
let defaultTimeZone: string | undefined

/** Format de date choisi par la personne ; absent : « 3 mars 2026 » pour la date en toutes lettres. */
let preferredDateFormat: 'long' | 'medium' | 'short' | undefined

/** Formateurs construits pour le fuseau par défaut courant. */
type DateFormats = {
  dateTime: Intl.DateTimeFormat
  short: Intl.DateTimeFormat
  medium: Intl.DateTimeFormat
  long: Intl.DateTimeFormat
  time: Intl.DateTimeFormat
}

let cached: {
  locale: string
  timeZone: string | undefined
  dateFormat: string | undefined
  formats: DateFormats
} | null = null

const buildFormats = (
  locale: string,
  timeZone: string | undefined,
  dateFormat: 'long' | 'medium' | 'short' | undefined,
): DateFormats => ({
  dateTime: new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }),
  short: new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }),
  medium: new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }),
  long: new Intl.DateTimeFormat(
    locale,
    dateFormat === undefined
      ? { day: 'numeric', month: 'long', year: 'numeric', timeZone }
      : { dateStyle: dateFormat, timeZone },
  ),
  time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }),
})

const formats = (): DateFormats => {
  const locale: string = formatLocale()
  if (
    cached === null ||
    cached.locale !== locale ||
    cached.timeZone !== defaultTimeZone ||
    cached.dateFormat !== preferredDateFormat
  ) {
    cached = {
      locale,
      timeZone: defaultTimeZone,
      dateFormat: preferredDateFormat,
      formats: buildFormats(locale, defaultTimeZone, preferredDateFormat),
    }
  }

  return cached.formats
}

/** Fixe le fuseau par défaut de l'instance ; un fuseau que le navigateur ne connaît pas est ignoré. */
export const setDefaultTimeZone = (timeZone: string | undefined): void => {
  try {
    if (timeZone !== undefined) {
      new Intl.DateTimeFormat(formatLocale(), { timeZone })
    }
    defaultTimeZone = timeZone
  } catch {
    defaultTimeZone = undefined
  }
}

/**
 * Jour d'aujourd'hui, `AAAA-MM-JJ`, dans le fuseau de la personne (à défaut celui de l'instance, puis celui du
 * navigateur) : le jour qu'elle voit sur son propre calendrier, quel que soit le fuseau de la machine.
 */
export const todayInZone = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: defaultTimeZone,
  }).format(now)

/** Fixe le format de date de la personne connectée ; absent, la date en toutes lettres garde sa forme d'origine. */
export const setPreferredDateFormat = (format: 'long' | 'medium' | 'short' | undefined): void => {
  preferredDateFormat = format
}

const shortRelative: () => Intl.RelativeTimeFormat = byLocale(
  (locale: string): Intl.RelativeTimeFormat =>
    new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' }),
)
const longRelative: () => Intl.RelativeTimeFormat = byLocale(
  (locale: string): Intl.RelativeTimeFormat =>
    new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'long' }),
)

/** Date et heure complètes, par exemple « 16/11/2026 09:12 ». */
export const formatDateTime = (iso: string): string => formats().dateTime.format(new Date(iso))

/** Date courte, par exemple « 16/11/2026 ». */
export const formatShortDate = (iso: string): string => formats().short.format(new Date(iso))

/** Date en toutes lettres, par exemple « 3 mars 2026 ». */
export const formatLongDate = (iso: string): string => formats().long.format(new Date(iso))

/** Nombre de jours calendaires entre deux instants, selon le fuseau local. */
const calendarDaysBetween = (from: Date, to: Date): number => {
  const start = (date: Date): number =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

  return Math.round((start(to) - start(from)) / DAY_MS)
}

// Intl écrit « aujourd'hui » avec l'apostrophe typographique ; l'interface garde l'apostrophe droite.
const straightenApostrophe = (text: string): string => text.replaceAll('\u2019', "'")

const relativeText = (iso: string, now: Date): string => {
  const date: Date = new Date(iso)
  const elapsed: number = now.getTime() - date.getTime()

  if (elapsed < MINUTE_MS) {
    return shortRelative().format(0, 'second')
  }
  if (elapsed < HOUR_MS) {
    return shortRelative().format(-Math.floor(elapsed / MINUTE_MS), 'minute')
  }

  const days: number = calendarDaysBetween(date, now)
  if (days <= 1) {
    return `${longRelative().format(-days, 'day')}, ${formats().time.format(date)}`
  }
  if (days < RELATIVE_DAYS_MAX) {
    return longRelative().format(-days, 'day')
  }

  return formats().medium.format(date)
}

/**
 * Date relative dans la langue affichée : « il y a 4 min », « aujourd'hui, 08:37 », « hier, 18:12 »,
 * « il y a 3 jours », puis « 13 nov. 2026 » au-delà d'une semaine.
 */
export const formatRelative = (iso: string, now: Date = new Date()): string =>
  straightenApostrophe(relativeText(iso, now))

/** Met la première lettre en capitale, pour une date en début de cellule. */
export const capitalizeFirst = (text: string): string =>
  text === '' ? text : `${text.charAt(0).toLocaleUpperCase(formatLocale())}${text.slice(1)}`
