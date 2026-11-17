import { describe, expect, it } from 'vitest'

import {
  formatPoints,
  parsePoints,
  pointsToInput,
} from '@/pages/projects/tickets/shared/points.utils'

describe('parsePoints', () => {
  it('lit un champ vide comme « non estimé »', () => {
    expect(parsePoints('')).toEqual({ valid: true, value: null })
    expect(parsePoints('   ')).toEqual({ valid: true, value: null })
  })

  it('accepte de 0 à 999 avec une décimale au plus, virgule ou point', () => {
    expect(parsePoints('0')).toEqual({ valid: true, value: 0 })
    expect(parsePoints('5')).toEqual({ valid: true, value: 5 })
    expect(parsePoints('2,5')).toEqual({ valid: true, value: 2.5 })
    expect(parsePoints('2.5')).toEqual({ valid: true, value: 2.5 })
    expect(parsePoints('999')).toEqual({ valid: true, value: 999 })
  })

  it('refuse le reste', () => {
    for (const text of ['1000', '-1', '2,55', 'a', '1e2', '2,', ',5', '1 2']) {
      expect(parsePoints(text).valid).toBe(false)
    }
  })
})

describe('affichage des points', () => {
  it('écrit à la française sans décimale inutile', () => {
    expect(formatPoints(3)).toBe('3')
    expect(formatPoints(2.5)).toBe('2,5')
    expect(pointsToInput(2.5)).toBe('2,5')
    expect(pointsToInput(null)).toBe('')
  })
})
