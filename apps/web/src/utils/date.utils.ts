const LOCALE: string = 'fr-FR'

const MINUTE_MS: number = 60 * 1000
const HOUR_MS: number = 60 * MINUTE_MS
const DAY_MS: number = 24 * HOUR_MS
/** Au-delà de ce nombre de jours, une date relative cède la place à la date courte. */
const RELATIVE_DAYS_MAX: number = 7

const dateTimeFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const shortDateFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const mediumDateFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const longDateFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const timeFormat: Intl.DateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
})
const shortRelative: Intl.RelativeTimeFormat = new Intl.RelativeTimeFormat(LOCALE, {
  numeric: 'auto',
  style: 'short',
})
const longRelative: Intl.RelativeTimeFormat = new Intl.RelativeTimeFormat(LOCALE, {
  numeric: 'auto',
  style: 'long',
})

/** Date et heure complètes, par exemple « 16/11/2026 09:12 ». */
export const formatDateTime = (iso: string): string => dateTimeFormat.format(new Date(iso))

/** Date courte, par exemple « 16/11/2026 ». */
export const formatShortDate = (iso: string): string => shortDateFormat.format(new Date(iso))

/** Date en toutes lettres, par exemple « 3 mars 2026 ». */
export const formatLongDate = (iso: string): string => longDateFormat.format(new Date(iso))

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
    return shortRelative.format(0, 'second')
  }
  if (elapsed < HOUR_MS) {
    return shortRelative.format(-Math.floor(elapsed / MINUTE_MS), 'minute')
  }

  const days: number = calendarDaysBetween(date, now)
  if (days <= 1) {
    return `${longRelative.format(-days, 'day')}, ${timeFormat.format(date)}`
  }
  if (days < RELATIVE_DAYS_MAX) {
    return longRelative.format(-days, 'day')
  }

  return mediumDateFormat.format(date)
}

/**
 * Date relative en français : « il y a 4 min », « aujourd'hui, 08:37 », « hier, 18:12 »,
 * « il y a 3 jours », puis « 13 nov. 2026 » au-delà d'une semaine.
 */
export const formatRelative = (iso: string, now: Date = new Date()): string =>
  straightenApostrophe(relativeText(iso, now))

/** Met la première lettre en capitale, pour une date en début de cellule. */
export const capitalizeFirst = (text: string): string =>
  text === '' ? text : `${text.charAt(0).toLocaleUpperCase(LOCALE)}${text.slice(1)}`
