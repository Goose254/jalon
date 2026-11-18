import { describe, expect, it } from 'vitest'

import { daysUntil, expiryState } from '@/pages/admin/integrations/tokenExpiry.utils'

const NOW = new Date('2026-11-17T12:00:00.000Z')

describe('expiryState', () => {
  it("ne dit rien d'un jeton sans date", () => {
    expect(expiryState(null, NOW)).toBe('unknown')
  })

  it('signale un jeton qui expire dans trente jours ou moins', () => {
    expect(expiryState('2026-12-17T11:00:00.000Z', NOW)).toBe('soon')
    expect(expiryState('2026-11-18T12:00:00.000Z', NOW)).toBe('soon')
  })

  it('laisse valable un jeton qui expire dans plus de trente jours', () => {
    expect(expiryState('2026-12-18T12:00:00.000Z', NOW)).toBe('valid')
  })

  it('signale un jeton expiré, à la seconde près', () => {
    expect(expiryState('2026-11-17T12:00:00.000Z', NOW)).toBe('expired')
    expect(expiryState('2026-11-01T00:00:00.000Z', NOW)).toBe('expired')
  })
})

describe('daysUntil', () => {
  it('compte les jours restants, arrondis au supérieur', () => {
    expect(daysUntil('2026-11-27T11:00:00.000Z', NOW)).toBe(10)
    expect(daysUntil('2026-11-16T12:00:00.000Z', NOW)).toBe(-1)
  })
})
