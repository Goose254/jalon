// -- Imports bibliothèques --
import { RECURRENCE_RUNS_KEPT, isTimeZone, nextOccurrences, occurrencesAfter } from '@jalon/shared'
import type { RecurrenceSchedule } from '@jalon/shared'

// -- Imports internes --
import type { RecurrencePass, RecurrenceRecord } from './recurrence.types.js'

/** Un fuseau disparu ne sait plus dater la suite : l'heure universelle tient lieu de repère jusqu'à la correction. */
const datable = (schedule: RecurrenceSchedule): RecurrenceSchedule =>
  isTimeZone(schedule.timeZone) ? schedule : { ...schedule, timeZone: 'UTC' }

/** La première occurrence après `after`, `done` étant déjà passées ; nulle quand le calendrier est terminé. */
export const nextRun = (schedule: RecurrenceSchedule, after: Date, done: number): Date | null =>
  nextOccurrences(datable(schedule), { after, limit: 1, done })[0] ?? null

/** Le passage à écrire : l'occurrence échue la plus récente, les autres comme manquées, et la suite du calendrier. */
export const passOf = (recurrence: RecurrenceRecord, expected: Date, now: Date): RecurrencePass => {
  const { occurrences } = recurrence
  const schedule = datable(recurrence.schedule)
  const left =
    schedule.end.kind === 'count' ? schedule.end.count - occurrences : Number.POSITIVE_INFINITY
  const due = [expected]
  for (const occurrence of occurrencesAfter(schedule, expected)) {
    if (occurrence > now || due.length >= left) {
      break
    }
    due.push(occurrence)
  }
  const occurrence = due.at(-1) ?? expected

  return {
    id: recurrence.id,
    expected,
    occurrence,
    missed: due.slice(0, -1).slice(-RECURRENCE_RUNS_KEPT),
    elapsed: due.length,
    next: nextRun(schedule, now, occurrences + due.length),
    now,
  }
}
