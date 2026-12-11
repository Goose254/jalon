import { describe, expect, it } from 'vitest'

import {
  gridOf,
  isoWeekOf,
  periodFromParams,
  periodParams,
  rangeOf,
  shiftPeriod,
  weekdayOf,
  weeksInYear,
} from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import type { CalendarWeek } from '@/components/ui/organisms/types/calendar.types'

const datesOf = (weeks: CalendarWeek[]): string[] =>
  weeks.flatMap((week) => week.days.map((day) => day.date))

describe('calendarPeriod.utils', () => {
  it('compte les jours de la semaine depuis le lundi', () => {
    expect(weekdayOf('2026-12-07')).toBe(0)
    expect(weekdayOf('2026-12-13')).toBe(6)
    expect(weekdayOf('1970-01-01')).toBe(3)
  })

  it("numérote les semaines ISO, au passage de l'année compris", () => {
    expect(isoWeekOf('2026-12-10')).toEqual({ year: 2026, week: 50 })
    expect(isoWeekOf('2027-01-01')).toEqual({ year: 2026, week: 53 })
    expect(isoWeekOf('2024-12-30')).toEqual({ year: 2025, week: 1 })
    expect(weeksInYear(2026)).toBe(53)
    expect(weeksInYear(2025)).toBe(52)
  })

  it("bâtit la grille d'un mois du lundi au dimanche, jours voisins atténués", () => {
    const weeks: CalendarWeek[] = gridOf({ view: 'month', month: '2026-12' })
    const dates: string[] = datesOf(weeks)

    expect(weeks).toHaveLength(5)
    expect(dates[0]).toBe('2026-11-30')
    expect(dates.at(-1)).toBe('2027-01-03')
    expect(weeks[0]?.days[0]?.inPeriod).toBe(false)
    expect(weeks[0]?.days[1]?.inPeriod).toBe(true)
    expect(weeks.map((week) => week.number)).toEqual([49, 50, 51, 52, 53])
  })

  it('tient un février bissextile et un mois de six rangées', () => {
    expect(datesOf(gridOf({ view: 'month', month: '2028-02' }))).toContain('2028-02-29')
    expect(gridOf({ view: 'month', month: '2027-02' })).toHaveLength(4)
    expect(gridOf({ view: 'month', month: '2026-08' })).toHaveLength(6)
  })

  it('bâtit une semaine en une rangée', () => {
    const weeks: CalendarWeek[] = gridOf({ view: 'week', week: '2026-W53' })

    expect(weeks).toHaveLength(1)
    expect(datesOf(weeks)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(rangeOf({ view: 'week', week: '2026-W53' })).toEqual({
      from: '2026-12-28',
      to: '2027-01-03',
    })
  })

  it("lit la période de l'adresse et ignore une valeur invalide", () => {
    const today: string = '2026-12-10'

    expect(periodFromParams(new URLSearchParams('mois=2027-03'), today)).toEqual({
      view: 'month',
      month: '2027-03',
    })
    expect(periodFromParams(new URLSearchParams('semaine=2026-W50'), today)).toEqual({
      view: 'week',
      week: '2026-W50',
    })
    expect(periodFromParams(new URLSearchParams('semaine=2025-W53'), today)).toEqual({
      view: 'month',
      month: '2026-12',
    })
    expect(periodFromParams(new URLSearchParams('mois=2026-13'), today)).toEqual({
      view: 'month',
      month: '2026-12',
    })
    expect(periodParams({ view: 'week', week: '2026-W50' })).toEqual({
      mois: null,
      semaine: '2026-W50',
    })
  })

  it("passe à la période voisine à travers l'année", () => {
    expect(shiftPeriod({ view: 'month', month: '2026-12' }, 1)).toEqual({
      view: 'month',
      month: '2027-01',
    })
    expect(shiftPeriod({ view: 'month', month: '2026-01' }, -1)).toEqual({
      view: 'month',
      month: '2025-12',
    })
    expect(shiftPeriod({ view: 'week', week: '2026-W53' }, 1)).toEqual({
      view: 'week',
      week: '2027-W01',
    })
    expect(shiftPeriod({ view: 'week', week: '2026-W01' }, -1)).toEqual({
      view: 'week',
      week: '2025-W52',
    })
  })
})
