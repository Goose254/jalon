import { describe, expect, it } from 'vitest'

import { computeCycleTime } from '../../../src/reports/engine/cycle-time.js'

const day = (n: number, hour = 0): Date => new Date(Date.UTC(2026, 10, n, hour))

describe('durée de traitement', () => {
  const rows = [
    { key: 'T-1', title: 'a', startedAt: day(1), finishedAt: day(2) },
    { key: 'T-2', title: 'b', startedAt: day(1), finishedAt: day(3) },
    { key: 'T-3', title: 'c', startedAt: day(1), finishedAt: day(4) },
    { key: 'T-4', title: 'd', startedAt: day(1), finishedAt: day(11) },
    { key: 'T-5', title: 'e', startedAt: day(3, 12), finishedAt: day(4) },
    { key: 'T-6', title: 'sans départ', startedAt: null, finishedAt: day(5) },
  ]

  it('médiane, 85e centile (rang le plus proche) et extrêmes sur les durées affichées', () => {
    const cycle = computeCycleTime(rows)

    // Durées triées : 0,5 ; 1 ; 2 ; 3 ; 10.
    expect(cycle.points.map((point) => point.days)).toEqual([1, 2, 3, 10, 0.5])
    expect(cycle.stats).toEqual({ count: 5, median: 2, p85: 10, min: 0.5, max: 10 })
    expect(cycle.withoutStart).toBe(1)
  })

  it("la médiane d'un nombre pair est la moyenne des deux valeurs du milieu", () => {
    const cycle = computeCycleTime(rows.slice(0, 4))

    expect(cycle.stats.median).toBe(2.5)
    expect(cycle.stats.p85).toBe(10)
  })

  it('classe les durées dans des classes de largeur ronde dont la somme est le nombre de tickets', () => {
    const cycle = computeCycleTime(rows)

    expect(cycle.distribution.reduce((sum, bin) => sum + bin.count, 0)).toBe(5)
    expect(cycle.distribution[0]).toEqual({ from: 0, to: 1, count: 1 })
    expect(cycle.distribution.at(-1)).toEqual({ from: 10, to: 11, count: 1 })
  })

  it("une période sans ticket terminé n'a ni statistique ni classe", () => {
    const cycle = computeCycleTime([])

    expect(cycle.stats).toEqual({ count: 0, median: null, p85: null, min: null, max: null })
    expect(cycle.distribution).toEqual([])
  })
})
