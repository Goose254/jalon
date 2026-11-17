import { describe, expect, it } from 'vitest'

import {
  addDays,
  addMonths,
  daysBetween,
  formatCalendarDate,
  formatMonthShort,
  fromDayNumber,
  isCalendarDate,
  startOfMonth,
  todayDate,
  toDayNumber,
} from '@/utils/calendarDate.utils'

describe('dates calendaires', () => {
  it('reconnaît les jours qui existent', () => {
    expect(isCalendarDate('2026-02-28')).toBe(true)
    expect(isCalendarDate('2024-02-29')).toBe(true)
    expect(isCalendarDate('2026-02-29')).toBe(false)
    expect(isCalendarDate('2026-13-01')).toBe(false)
    expect(isCalendarDate('2026-1-1')).toBe(false)
    expect(isCalendarDate('')).toBe(false)
  })

  it('numérote les jours sans trou ni doublon autour des changements d heure', () => {
    // Passage à l'heure d'été (29 mars 2026) et à l'heure d'hiver (25 octobre 2026) en Europe.
    expect(daysBetween('2026-03-28', '2026-03-29')).toBe(1)
    expect(daysBetween('2026-03-29', '2026-03-30')).toBe(1)
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365)
    expect(fromDayNumber(toDayNumber('2026-10-25'))).toBe('2026-10-25')
  })

  it('décale de jours à travers les fins de mois et d année', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('décale de mois en gardant le dernier jour quand le jour n existe plus', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15')
    expect(addMonths('2026-01-15', -2)).toBe('2025-11-15')
  })

  it('donne le premier jour du mois', () => {
    expect(startOfMonth('2026-11-17')).toBe('2026-11-01')
  })

  it('écrit la date sans la déplacer', () => {
    expect(formatCalendarDate('2026-03-03', 'long')).toBe('3 mars 2026')
    expect(formatCalendarDate('2026-03-03', 'short')).toBe('03/03/2026')
    expect(formatCalendarDate('2026-03-29')).toBe('29 mars 2026')
    expect(formatCalendarDate('2026-10-25')).toBe('25 octobre 2026')
    expect(formatCalendarDate('2026-12-31', 'medium')).toBe('31 déc. 2026')
    expect(formatMonthShort('2026-11-01')).toBe('nov.')
  })

  it('rend tel quel un texte qui n est pas une date', () => {
    expect(formatCalendarDate('demain')).toBe('demain')
  })

  it('lit le jour local de la personne', () => {
    expect(todayDate(new Date(2026, 10, 3, 23, 59))).toBe('2026-11-03')
    expect(todayDate(new Date(2026, 2, 29, 0, 30))).toBe('2026-03-29')
  })
})
