// -- Imports internes --
import { round2 } from './days.js'

/** Un ticket terminé : première entrée dans un statut en cours, dernière entrée dans un statut terminé. */
export type CycleRow = {
  key: string
  title: string
  startedAt: Date | null
  finishedAt: Date
}

export type CyclePoint = { key: string; title: string; finishedAt: string; days: number }

export type CycleBin = { from: number; to: number; count: number }

export type CycleStats = {
  count: number
  median: number | null
  p85: number | null
  min: number | null
  max: number | null
}

export type CycleTime = {
  stats: CycleStats
  points: CyclePoint[]
  distribution: CycleBin[]
  /** Tickets terminés sur la période qui n'ont jamais été « en cours » : ils n'ont pas de durée. */
  withoutStart: number
}

const MS_PER_DAY = 86_400_000

/** Pas des classes de la distribution : le plus petit pas « rond » (1, 2, 5, 10...) qui tient en 12 classes. */
const binWidth = (max: number): number => {
  for (const unit of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
    if (max / unit <= 12) {
      return unit
    }
  }

  return 1000
}

/** Médiane : la moyenne des deux valeurs du milieu pour un nombre pair. Les valeurs sont triées. */
const medianOf = (sorted: readonly number[]): number | null => {
  const n = sorted.length
  if (n === 0) {
    return null
  }
  const middle = Math.floor(n / 2)

  return n % 2 === 1
    ? (sorted[middle] as number)
    : round2(((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2)
}

/** Rang le plus proche : la plus petite valeur dont au moins 85 % des durées sont inférieures ou égales. */
const nearestRank = (sorted: readonly number[], fraction: number): number | null =>
  sorted.length === 0
    ? null
    : (sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)] as number)

/** Durée de chaque ticket en jours (deux décimales), statistiques et distribution ; les statistiques portent sur les durées arrondies affichées. */
export const computeCycleTime = (rows: readonly CycleRow[]): CycleTime => {
  const points: CyclePoint[] = rows.flatMap((row): CyclePoint[] =>
    row.startedAt === null || row.startedAt.getTime() > row.finishedAt.getTime()
      ? []
      : [
          {
            key: row.key,
            title: row.title,
            finishedAt: row.finishedAt.toISOString(),
            days: round2((row.finishedAt.getTime() - row.startedAt.getTime()) / MS_PER_DAY),
          },
        ],
  )
  const sorted = points.map((point) => point.days).sort((a, b) => a - b)
  const stats: CycleStats = {
    count: sorted.length,
    median: medianOf(sorted),
    p85: nearestRank(sorted, 0.85),
    min: sorted[0] ?? null,
    max: sorted.at(-1) ?? null,
  }
  const width = binWidth(stats.max ?? 0)
  const binCount = Math.max(1, Math.floor((stats.max ?? 0) / width) + 1)
  const distribution: CycleBin[] =
    sorted.length === 0
      ? []
      : Array.from({ length: binCount }, (_, index) => ({
          from: index * width,
          to: (index + 1) * width,
          count: sorted.filter((value) => Math.floor(value / width) === index).length,
        }))

  return {
    stats,
    points,
    distribution,
    withoutStart: rows.length - points.length,
  }
}
