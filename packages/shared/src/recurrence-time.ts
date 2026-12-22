/*
 * Dates d'une récurrence. Une occurrence est une date locale et une heure entière dans le fuseau de la récurrence ; les
 * jours se comptent en entiers depuis le 1er janvier 1970, et seul le passage à l'instant consulte `Intl`.
 */

// -- Imports internes --
import type { RecurrenceFrequency, RecurrenceSchedule } from './recurrence.js'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/** Au-delà de tant de jours sans occurrence, le calendrier n'en a plus : le plus long intervalle fait 24 mois. */
const HORIZON_DAYS = 800

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatterOf = (timeZone: string): Intl.DateTimeFormat => {
  const known = formatters.get(timeZone)
  if (known !== undefined) {
    return known
  }
  const created = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })
  formatters.set(timeZone, created)

  return created
}

/** L'heure affichée dans le fuseau à cet instant, écrite comme si elle était en UTC. */
const wallAt = (instant: number, timeZone: string): number => {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {}
  for (const { type, value } of formatterOf(timeZone).formatToParts(instant)) {
    parts[type] = Number(value)
  }
  const { year = 1970, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts

  return Date.UTC(year, month - 1, day, hour, minute, second)
}

/**
 * L'instant d'une heure locale. Une heure qui se répète (retour à l'heure d'hiver) vaut sa première fois ; une heure
 * qui n'existe pas (passage à l'heure d'été) vaut le premier instant qui la suit.
 */
const instantOf = (wall: number, timeZone: string): number => {
  const offsets = [wall - DAY_MS, wall + DAY_MS].map((at) => wallAt(at, timeZone) - at)
  for (const offset of offsets) {
    if (wallAt(wall - offset, timeZone) === wall) {
      return wall - offset
    }
  }
  let before = wall - Math.max(...offsets)
  let after = wall - Math.min(...offsets)
  while (after - before > MINUTE_MS) {
    const middle = before + Math.floor((after - before) / MINUTE_MS / 2) * MINUTE_MS
    if (wallAt(middle, timeZone) < wall) {
      before = middle
    } else {
      after = middle
    }
  }

  return after
}

const dayOf = (date: string): number => Date.parse(`${date}T00:00:00Z`) / DAY_MS

/** Jour de la semaine, de 0 (lundi) à 6 (dimanche). */
const weekdayOf = (day: number): number => (((day + 3) % 7) + 7) % 7

const weekOf = (day: number): number => Math.floor((day + 3) / 7)

/** Rang du jour parmi les jours ouvrés ; un samedi et un dimanche prennent le rang du lundi qui suit. */
const workingIndexOf = (day: number): number => weekOf(day) * 5 + Math.min(weekdayOf(day), 5)

const monthOf = (day: number): { index: number; date: number; length: number } => {
  const value = new Date(day * DAY_MS)
  const year = value.getUTCFullYear()
  const month = value.getUTCMonth()

  return {
    index: year * 12 + month,
    date: value.getUTCDate(),
    length: new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  }
}

/** Vrai quand le calendrier tombe ce jour-là ; l'intervalle se compte depuis la semaine ou le mois du premier jour. */
const fallsOn = (frequency: RecurrenceFrequency, start: number, day: number): boolean => {
  if (frequency.kind === 'daily') {
    return frequency.workingDays
      ? weekdayOf(day) < 5 && (workingIndexOf(day) - workingIndexOf(start)) % frequency.every === 0
      : (day - start) % frequency.every === 0
  }
  if (frequency.kind === 'weekly') {
    return (
      frequency.weekdays.includes(weekdayOf(day) + 1) &&
      (weekOf(day) - weekOf(start)) % frequency.every === 0
    )
  }
  const { index, date, length } = monthOf(day)

  return (
    date === (frequency.day === 'last' ? length : Math.min(frequency.day, length)) &&
    (index - monthOf(start).index) % frequency.every === 0
  )
}

/** Les occurrences strictement postérieures à `after`, dans l'ordre, jusqu'à la date de fin ; la fin par nombre est à l'appelant. */
export const occurrencesAfter = function* (
  { frequency, hour, timeZone, startDate, end }: RecurrenceSchedule,
  after: Date,
): Generator<Date, void, undefined> {
  const start = dayOf(startDate)
  const last = end.kind === 'date' ? dayOf(end.date) : Number.POSITIVE_INFINITY
  let previous = after.getTime()
  let day = Math.max(start, Math.floor(wallAt(previous, timeZone) / DAY_MS) - 1)
  let horizon = day + HORIZON_DAYS
  for (; day <= last && day <= horizon; day += 1) {
    if (fallsOn(frequency, start, day)) {
      horizon = day + HORIZON_DAYS
      const instant = instantOf(day * DAY_MS + hour * HOUR_MS, timeZone)
      if (instant > previous) {
        previous = instant
        yield new Date(instant)
      }
    }
  }
}

/** Les `limit` premières occurrences après `after` ; `done` compte celles déjà passées, pour une fin par nombre. */
export const nextOccurrences = (
  schedule: RecurrenceSchedule,
  { after, limit, done = 0 }: { after: Date; limit: number; done?: number },
): Date[] => {
  const left = schedule.end.kind === 'count' ? Math.min(limit, schedule.end.count - done) : limit
  const found: Date[] = []
  if (left <= 0) {
    return found
  }
  for (const occurrence of occurrencesAfter(schedule, after)) {
    found.push(occurrence)
    if (found.length >= left) {
      break
    }
  }

  return found
}

/** La date locale (AAAA-MM-JJ) d'un instant dans un fuseau. */
export const localDateIn = (instant: Date, timeZone: string): string =>
  new Date(wallAt(instant.getTime(), timeZone)).toISOString().slice(0, 10)

/** Numéro de semaine ISO (1 à 53) d'une date AAAA-MM-JJ. */
export const isoWeekOf = (date: string): number => {
  const thursday = dayOf(date) - weekdayOf(dayOf(date)) + 3
  const firstDay = Date.UTC(new Date(thursday * DAY_MS).getUTCFullYear(), 0, 1) / DAY_MS

  return Math.floor((thursday - firstDay) / 7) + 1
}
