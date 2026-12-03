// -- Imports bibliothèques --
import type { FlowGroup, IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import { dayRange } from './days.js'
import type { Day } from './days.js'

/** Variation du nombre de tickets d'un statut un jour donné ; `day` nul regroupe tout ce qui précède la période. */
export type FlowDelta = { day: Day | null; statusId: string; name: string | null; delta: number }

export type FlowStatus = { id: string; name: string; category: IssueStatusCategory }

export type FlowSeries = { key: string; name: string; category: IssueStatusCategory | null }

export type FlowDay = { date: Day; counts: number[]; total: number }

export type CumulativeFlow = { series: FlowSeries[]; days: FlowDay[] }

const CATEGORIES: readonly IssueStatusCategory[] = ['todo', 'in_progress', 'done']

/**
 * Nombre de tickets par statut (ou par catégorie) à la fin de chaque jour. Les variations sont celles de l'historique,
 * rangées par identifiant de statut : renommer un statut ne coupe donc pas sa série, qui porte son nom actuel. Un statut
 * supprimé depuis garde le nom que l'historique lui donnait et compte comme « à faire » par catégorie.
 */
export const computeCumulativeFlow = (
  deltas: readonly FlowDelta[],
  statuses: readonly FlowStatus[],
  from: Day,
  to: Day,
  group: FlowGroup,
): CumulativeFlow => {
  const known = new Map(statuses.map((status) => [status.id, status]))
  const removed = new Map<string, string>()
  for (const delta of deltas) {
    if (!known.has(delta.statusId) && !removed.has(delta.statusId)) {
      removed.set(delta.statusId, delta.name ?? delta.statusId)
    }
  }
  const series: FlowSeries[] =
    group === 'category'
      ? CATEGORIES.map((category) => ({ key: category, name: category, category }))
      : [
          ...statuses.map((status) => ({
            key: status.id,
            name: status.name,
            category: status.category,
          })),
          ...[...removed].map(([id, name]) => ({ key: id, name, category: null })),
        ]
  const slot = new Map<string, number>()
  for (const [index, entry] of series.entries()) {
    slot.set(entry.key, index)
  }
  const slotOf = (statusId: string): number => {
    const key = group === 'category' ? (known.get(statusId)?.category ?? 'todo') : statusId

    return slot.get(key) ?? 0
  }

  const running = series.map(() => 0)
  const byDay = new Map<Day, FlowDelta[]>()
  for (const delta of deltas) {
    if (delta.day === null || delta.day < from) {
      running[slotOf(delta.statusId)] = (running[slotOf(delta.statusId)] ?? 0) + delta.delta
    } else {
      byDay.set(delta.day, [...(byDay.get(delta.day) ?? []), delta])
    }
  }

  const days: FlowDay[] = dayRange(from, to).map((date) => {
    for (const delta of byDay.get(date) ?? []) {
      running[slotOf(delta.statusId)] = (running[slotOf(delta.statusId)] ?? 0) + delta.delta
    }
    const counts = running.map((count) => Math.max(0, count))

    return { date, counts, total: counts.reduce((sum, count) => sum + count, 0) }
  })

  return { series, days }
}
