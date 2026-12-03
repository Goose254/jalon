// -- Imports bibliothèques --
import type { ReportMetric } from '@jalon/shared'

// -- Imports internes --
import { addDays, daysBetween, dayRange, round1 } from './days.js'
import type { Day, DayOf } from './days.js'

/** Un changement d'une valeur d'un ticket, à un instant ; `before` et `after` valent `null` quand la valeur est absente. */
export type ValueEvent<T> = { at: Date; before: T; after: T }

/** Un ticket à suivre : où il se trouvait au départ, et les changements qui ont fait varier son statut, ses points et son appartenance. */
export type ProgressIssue = {
  id: string
  key: string
  /** Appartenance à l'ensemble suivi (le sprint, la version) à l'origine de la période. */
  initiallyIn: boolean
  /** Changements d'appartenance, du plus ancien au plus récent : `after` vaut vrai quand le ticket entre. */
  membership: ValueEvent<boolean>[]
  status: ValueEvent<string | null>[]
  currentStatusId: string
  points: ValueEvent<number | null>[]
  currentPoints: number | null
}

export type ProgressInput = {
  issues: readonly ProgressIssue[]
  metric: ReportMetric
  /** Statuts de la catégorie terminée, vus d'aujourd'hui. */
  doneStatusIds: ReadonlySet<string>
  /** Instant d'origine : les changements d'appartenance antérieurs sont ignorés, la photo de départ les résume. */
  origin: Date
  /** Les retraits d'appartenance à partir de cet instant ne sont pas des changements de portée (report de clôture). */
  ignoreRemovalsFrom: Date | null
  from: Day
  to: Day
  /** Dernier jour dont l'état est connu ; les jours suivants n'ont que la droite idéale. */
  asOf: Day
  /** Jour où la droite idéale touche zéro ; `null` sans droite idéale. */
  idealEnd: Day | null
  dayOf: DayOf
}

export type ProgressDay = {
  date: Day
  scope: number | null
  done: number | null
  remaining: number | null
  ideal: number | null
}

/** Ce qui a changé la portée un jour donné : tickets entrés, sortis, et variation d'estimation des tickets présents. */
export type ScopeChange = {
  date: Day
  added: number
  removed: number
  /** Poids (points ou tickets) des entrées et des sorties, à l'instant du changement. */
  addedWeight: number
  removedWeight: number
  /** Variation d'estimation des tickets présents (points seulement). */
  estimate: number
}

export type ProgressSeries = {
  /** Poids de la portée à l'origine. */
  committed: number
  days: ProgressDay[]
  changes: ScopeChange[]
}

/** Valeur à un instant : celle du dernier changement qui l'a précédé ; sinon l'« avant » du plus ancien ; sinon la valeur actuelle. */
const valueAt = <T>(
  events: readonly ValueEvent<T>[],
  isAtOrBefore: (at: Date) => boolean,
  current: T,
): T => {
  let last: ValueEvent<T> | undefined
  for (const event of events) {
    if (!isAtOrBefore(event.at)) {
      break
    }
    last = event
  }
  if (last !== undefined) {
    return last.after
  }

  return events[0] === undefined ? current : events[0].before
}

const memberAt = (
  issue: ProgressIssue,
  events: readonly ValueEvent<boolean>[],
  isAtOrBefore: (at: Date) => boolean,
): boolean => {
  let member = issue.initiallyIn
  for (const event of events) {
    if (!isAtOrBefore(event.at)) {
      break
    }
    member = event.after
  }

  return member
}

/**
 * Avancement par jour d'un ensemble de tickets (un sprint, une version). L'état d'un jour est celui de sa fin, dans le
 * fuseau de l'instance. Un ticket pèse sa valeur de points ce jour-là (zéro sans estimation) ou 1 quand la mesure est
 * le nombre de tickets ; il compte dans la portée tant qu'il est dans l'ensemble, et comme terminé tant que son
 * statut est de la catégorie terminée. Un ticket qui sort de l'ensemble sort aussi des deux sommes ; une réouverture
 * fait remonter le reste. La droite idéale descend de la portée d'origine à zéro, sans suivre les changements de portée.
 */
export const computeProgress = (input: ProgressInput): ProgressSeries => {
  const weight = (issue: ProgressIssue, isAtOrBefore: (at: Date) => boolean): number =>
    input.metric === 'issues' ? 1 : (valueAt(issue.points, isAtOrBefore, issue.currentPoints) ?? 0)
  const done = (issue: ProgressIssue, isAtOrBefore: (at: Date) => boolean): boolean =>
    input.doneStatusIds.has(valueAt(issue.status, isAtOrBefore, issue.currentStatusId) ?? '')

  const memberships = new Map<string, ValueEvent<boolean>[]>(
    input.issues.map((issue) => [
      issue.id,
      issue.membership.filter(
        (event) =>
          event.at.getTime() >= input.origin.getTime() &&
          !(
            !event.after &&
            input.ignoreRemovalsFrom !== null &&
            event.at.getTime() >= input.ignoreRemovalsFrom.getTime()
          ),
      ),
    ]),
  )
  const events = (issue: ProgressIssue): ValueEvent<boolean>[] => memberships.get(issue.id) ?? []

  const atOrigin = (at: Date): boolean => at.getTime() <= input.origin.getTime()
  const committed = round1(
    input.issues.reduce((sum, issue) => sum + (issue.initiallyIn ? weight(issue, atOrigin) : 0), 0),
  )

  const span = input.idealEnd === null ? 0 : Math.max(1, daysBetween(input.from, input.idealEnd))
  const days: ProgressDay[] = dayRange(input.from, input.to).map((date, index) => {
    const ideal =
      input.idealEnd === null ? null : round1(Math.max(0, committed * (1 - index / span)))
    if (date > input.asOf) {
      return { date, scope: null, done: null, remaining: null, ideal }
    }
    const upToDay = (at: Date): boolean => input.dayOf(at) <= date
    let scope = 0
    let finished = 0
    for (const issue of input.issues) {
      if (!memberAt(issue, events(issue), upToDay)) {
        continue
      }
      const value = weight(issue, upToDay)
      scope += value
      if (done(issue, upToDay)) {
        finished += value
      }
    }

    return {
      date,
      scope: round1(scope),
      done: round1(finished),
      remaining: round1(scope - finished),
      ideal,
    }
  })

  return { committed, days, changes: scopeChanges(input, events, weight) }
}

const scopeChanges = (
  input: ProgressInput,
  eventsOf: (issue: ProgressIssue) => ValueEvent<boolean>[],
  weight: (issue: ProgressIssue, isAtOrBefore: (at: Date) => boolean) => number,
): ScopeChange[] => {
  const byDay = new Map<Day, ScopeChange>()
  const entry = (date: Day): ScopeChange => {
    const known = byDay.get(date)
    if (known !== undefined) {
      return known
    }
    const created: ScopeChange = {
      date,
      added: 0,
      removed: 0,
      addedWeight: 0,
      removedWeight: 0,
      estimate: 0,
    }
    byDay.set(date, created)

    return created
  }

  for (const issue of input.issues) {
    const own = eventsOf(issue)
    for (const event of own) {
      const date = input.dayOf(event.at)
      if (date < input.from || date > input.to || event.at.getTime() <= input.origin.getTime()) {
        continue
      }
      const atEvent = (at: Date): boolean => at.getTime() <= event.at.getTime()
      const change = entry(date)
      // Un ticket qui entre pèse sa valeur du moment ; un ticket qui sort, celle qu'il avait avant de sortir.
      const value = weight(issue, atEvent)
      if (event.after) {
        change.added += 1
        change.addedWeight = round1(change.addedWeight + value)
      } else {
        change.removed += 1
        change.removedWeight = round1(change.removedWeight + value)
      }
    }
    if (input.metric !== 'points') {
      continue
    }
    for (const event of issue.points) {
      const date = input.dayOf(event.at)
      if (date < input.from || date > input.to || event.at.getTime() <= input.origin.getTime()) {
        continue
      }
      const present = memberAt(issue, own, (at) => at.getTime() <= event.at.getTime())
      if (present) {
        const change = entry(date)
        change.estimate = round1(change.estimate + ((event.after ?? 0) - (event.before ?? 0)))
      }
    }
  }

  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** Les jours de la période, bornés : depuis `to`, au plus `maxDays` jours en arrière. */
export const clipDays = (from: Day, to: Day, maxDays: number): { from: Day; clipped: boolean } =>
  daysBetween(from, to) + 1 > maxDays
    ? { from: addDays(to, -(maxDays - 1)), clipped: true }
    : { from, clipped: false }
