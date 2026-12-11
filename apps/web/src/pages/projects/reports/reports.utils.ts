// -- Imports bibliothèques --
import { REPORT_MAX_DAYS } from '@jalon/shared'

// -- Imports internes --
import type { ReportRange } from '@/types/overview/reports.types'

const MS_PER_DAY: number = 86_400_000

/** Aujourd'hui, au format `AAAA-MM-JJ`, dans le fuseau du navigateur. */
export const todayDay = (now: Date = new Date()): string => {
  const month: string = String(now.getMonth() + 1).padStart(2, '0')
  const date: string = String(now.getDate()).padStart(2, '0')

  return `${now.getFullYear()}-${month}-${date}`
}

const toMs = (day: string): number => Date.parse(`${day}T00:00:00.000Z`)

/** Le jour décalé de `count` jours. */
export const shiftDay = (day: string, count: number): string =>
  new Date(toMs(day) + count * MS_PER_DAY).toISOString().slice(0, 10)

/** Nombre de jours de `from` à `to` ; négatif quand la période est inversée. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((toMs(to) - toMs(from)) / MS_PER_DAY)

/** Période par défaut : les `days` derniers jours, aujourd'hui compris. */
export const defaultRange = (days: number, now: Date = new Date()): ReportRange => {
  const to: string = todayDay(now)

  return { from: shiftDay(to, -(days - 1)), to }
}

/** Vrai pour une période que l'API accepte : dates valides, ordre respecté, au plus `REPORT_MAX_DAYS` jours. */
export const validRange = (range: ReportRange): boolean => {
  const pattern: RegExp = /^\d{4}-\d{2}-\d{2}$/
  if (!pattern.test(range.from) || !pattern.test(range.to)) {
    return false
  }
  const span: number = daysBetween(range.from, range.to)

  return Number.isFinite(span) && span >= 0 && span < REPORT_MAX_DAYS
}

/** Les rapports d'un projet, dans l'ordre des onglets du sélecteur. */
export const REPORT_VIEWS = ['burndown', 'velocity', 'flow', 'cycle', 'version', 'time'] as const

export type ReportView = (typeof REPORT_VIEWS)[number]

/** Le dernier jour d'une série qui a une valeur : celui que les tuiles résument. */
export const lastValue = <T extends { scope: number | null }>(days: readonly T[]): T | undefined =>
  [...days].reverse().find((day: T): boolean => day.scope !== null)
