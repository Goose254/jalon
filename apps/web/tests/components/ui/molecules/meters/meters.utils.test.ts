import { describe, expect, it } from 'vitest'

import { barPercent, roundedShares } from '@/components/ui/molecules/meters/meters.utils'

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)

describe('roundedShares', () => {
  it('donne des parts entières dont la somme fait toujours 100', () => {
    expect(roundedShares([14, 9, 21])).toEqual([32, 20, 48])
    expect(roundedShares([1, 1, 1])).toEqual([34, 33, 33])
    expect(sum(roundedShares([1, 1, 1]))).toBe(100)
    for (const values of [
      [1, 2, 3],
      [7, 0, 993],
      [333, 333, 334],
      [5, 5, 5, 5, 5, 5, 5],
    ]) {
      expect(sum(roundedShares(values))).toBe(100)
    }
  })

  it("donne le reste au plus fort reste, puis à l'ordre", () => {
    expect(roundedShares([2, 1])).toEqual([67, 33])
    expect(roundedShares([1, 2])).toEqual([33, 67])
  })

  it("rend des zéros quand il n'y a rien, sans prétendre faire 100", () => {
    expect(roundedShares([0, 0, 0])).toEqual([0, 0, 0])
    expect(roundedShares([])).toEqual([])
  })

  it('une part toute seule fait 100', () => {
    expect(roundedShares([0, 12, 0])).toEqual([0, 100, 0])
  })
})

describe('barPercent', () => {
  it('rapporte la valeur à la plus grande', () => {
    expect(barPercent(8, 8)).toBe(100)
    expect(barPercent(4, 8)).toBe(50)
  })

  it('garde visible une petite valeur non nulle, et vide une valeur nulle', () => {
    expect(barPercent(1, 1000)).toBe(4)
    expect(barPercent(0, 8)).toBe(0)
    expect(barPercent(3, 0)).toBe(0)
  })
})
