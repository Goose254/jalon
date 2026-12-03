import { describe, expect, it } from 'vitest'

import {
  categoryTicks,
  formatDayMonth,
  formatNumber,
  labelIndices,
  linearScale,
  maxOf,
  nearestIndex,
  niceAxis,
  niceStep,
  timeTicks,
} from '@/components/ui/molecules/charts/chart.utils'

describe('échelles et graduations', () => {
  it("une échelle linéaire envoie le domaine dans l'intervalle, et un domaine réduit au milieu", () => {
    const scale = linearScale([0, 10], [100, 0])

    expect([scale(0), scale(5), scale(10)]).toEqual([100, 50, 0])
    expect(linearScale([3, 3], [0, 80])(3)).toBe(40)
  })

  it('choisit un pas rond (1, 2, 5, 10...) qui donne au plus le nombre de graduations voulu', () => {
    expect(niceStep(10, 5)).toBe(2)
    expect(niceStep(23, 5)).toBe(5)
    expect(niceStep(0.7, 5)).toBe(0.2)
    expect(niceStep(0, 5)).toBe(1)
  })

  it('graduations de 0 à une borne ronde qui couvre le maximum', () => {
    expect(niceAxis(11)).toEqual({ ticks: [0, 5, 10, 15], top: 15 })
    expect(niceAxis(0)).toEqual({ ticks: [0, 1], top: 1 })
    const { ticks, top } = niceAxis(8.4)

    expect(top).toBeGreaterThanOrEqual(8.4)
    expect(ticks[0]).toBe(0)
    expect(ticks.at(-1)).toBe(top)
  })

  it('étiquette au plus huit catégories, régulièrement, le premier et le dernier compris', () => {
    expect(labelIndices(5)).toEqual([0, 1, 2, 3, 4])
    const many = labelIndices(31)

    expect(many.length).toBeLessThanOrEqual(8)
    expect(many[0]).toBe(0)
    expect(many.at(-1)).toBe(30)
    expect(labelIndices(0)).toEqual([])
  })

  it('écrit un jour sans passer par un fuseau, et les nombres à la française', () => {
    expect(formatDayMonth('2026-11-03')).toBe('03/11')
    expect(formatNumber(1234.5).replace(/\s/g, ' ')).toBe('1 234,5')
    expect(formatNumber(0.125)).toBe('0,13')
  })

  it('les graduations de catégories tombent au milieu de chaque catégorie étiquetée', () => {
    const ticks = categoryTicks(
      ['a', 'b', 'c'],
      (category) => category.toUpperCase(),
      (index) => index * 10,
    )

    expect(ticks).toEqual([
      { position: 0, label: 'A' },
      { position: 10, label: 'B' },
      { position: 20, label: 'C' },
    ])
  })

  it('le maximum des séries ignore les trous, et le rang le plus proche borne le curseur', () => {
    expect(maxOf([{ values: [1, null, 7] }, { values: [3, 2] }])).toBe(7)
    expect(nearestIndex(0, 5, 400)).toBe(0)
    expect(nearestIndex(210, 5, 400)).toBe(2)
    expect(nearestIndex(9999, 5, 400)).toBe(4)
    expect(nearestIndex(10, 1, 400)).toBe(0)
  })

  it('les graduations de temps tombent sur des jours entiers et tiennent en huit', () => {
    const day = 86_400_000
    const ticks = timeTicks(0, 90 * day)

    expect(ticks.length).toBeLessThanOrEqual(9)
    expect(ticks.every((tick) => tick % day === 0)).toBe(true)
  })
})
