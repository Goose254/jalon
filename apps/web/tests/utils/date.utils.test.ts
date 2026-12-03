import { describe, expect, it } from 'vitest'

import {
  capitalizeFirst,
  formatDateTime,
  formatLongDate,
  formatRelative,
  formatShortDate,
  setDefaultTimeZone,
  setPreferredDateFormat,
} from '@/utils/date.utils'

const NOW: Date = new Date(2026, 10, 16, 14, 30)
// Intl sépare le nombre de l'unité par une espace insécable : le texte est comparé avec des espaces simples.
const plain = (text: string): string => text.replace(/\s/g, ' ')
const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString()

describe('date.utils', () => {
  it('formate une date et une heure en français', () => {
    expect(plain(formatDateTime(at(16, 9, 12)))).toBe('16/11/2026 09:12')
    expect(formatShortDate(at(16, 9, 12))).toBe('16/11/2026')
    expect(formatLongDate(at(3, 9, 0))).toBe('3 novembre 2026')
  })

  it('écrit les dates dans le fuseau et le format de la personne quand elle en a choisi', () => {
    const instant = '2026-11-03T23:30:00.000Z'
    setDefaultTimeZone('Asia/Tokyo')
    setPreferredDateFormat('short')
    try {
      expect(formatLongDate(instant)).toBe('04/11/2026')
      expect(plain(formatDateTime(instant))).toBe('04/11/2026 08:30')
      setPreferredDateFormat(undefined)
      expect(formatLongDate(instant)).toBe('4 novembre 2026')
    } finally {
      setDefaultTimeZone(undefined)
      setPreferredDateFormat(undefined)
    }
  })

  it('dit « maintenant » puis les minutes écoulées', () => {
    expect(formatRelative(at(16, 14, 30), NOW)).toBe('maintenant')
    expect(plain(formatRelative(at(16, 14, 26), NOW))).toBe('il y a 4 min')
  })

  it("donne l'heure pour aujourd'hui et hier", () => {
    expect(plain(formatRelative(at(16, 8, 37), NOW))).toBe("aujourd'hui, 08:37")
    expect(formatRelative(at(15, 18, 12), NOW)).toBe('hier, 18:12')
  })

  it("compte les jours puis donne la date au-delà d'une semaine", () => {
    expect(plain(formatRelative(at(13, 10, 0), NOW))).toBe('il y a 3 jours')
    expect(formatRelative(at(2, 10, 0), NOW)).toBe('2 nov. 2026')
  })

  it('met la première lettre en capitale', () => {
    expect(capitalizeFirst("aujourd'hui, 08:37")).toBe("Aujourd'hui, 08:37")
    expect(capitalizeFirst('')).toBe('')
  })
})
