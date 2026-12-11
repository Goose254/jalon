import { describe, expect, it } from 'vitest'

import {
  keyTarget,
  placeByDay,
  segmentsOf,
} from '@/components/ui/organisms/calendar/calendarLayout.utils'
import { gridOf } from '@/components/ui/organisms/calendar/calendarPeriod.utils'
import type { CalendarItem, CalendarWeek } from '@/components/ui/organisms/types/calendar.types'

const item = (id: string, date: string, extra: Partial<CalendarItem> = {}): CalendarItem => ({
  id,
  date,
  start: null,
  label: id,
  title: `Titre ${id}`,
  href: `/t/${id}`,
  statusLabel: 'À faire',
  tone: 'neutral',
  edge: null,
  done: false,
  overdue: false,
  movable: true,
  ...extra,
})

describe('calendarLayout.utils', () => {
  it('pose les éléments sur leur jour, les terminés en dernier', () => {
    const days: Map<string, CalendarItem[]> = placeByDay(
      [
        item('A-10', '2026-12-10', { done: true }),
        item('A-9', '2026-12-10'),
        item('A-2', '2026-12-11'),
      ],
      'month',
      false,
    )

    expect(days.get('2026-12-10')?.map((entry) => entry.id)).toEqual(['A-9', 'A-10'])
    expect(days.get('2026-12-11')).toHaveLength(1)
  })

  it('sort des jours les éléments dessinés en barres, en mois seulement', () => {
    const spanning: CalendarItem = item('A-1', '2026-12-10', { start: '2026-12-07' })

    expect(placeByDay([spanning], 'month', true).size).toBe(0)
    expect(placeByDay([spanning], 'month', false).get('2026-12-10')).toHaveLength(1)
    expect(placeByDay([spanning], 'week', true).get('2026-12-10')).toHaveLength(1)
  })

  it('découpe les intervalles par rangée et les range sur des lignes libres', () => {
    const week: CalendarWeek = gridOf({ view: 'week', week: '2026-W50' })[0] as CalendarWeek
    const segments = segmentsOf(week, [
      { id: 'court', start: '2026-12-08', end: '2026-12-09' },
      { id: 'long', start: '2026-12-01', end: '2026-12-20' },
      { id: 'après', start: '2026-12-10', end: '2026-12-11' },
    ])

    expect(segments.find((segment) => segment.id === 'long')).toMatchObject({
      column: 0,
      length: 7,
      lane: 0,
    })
    expect(segments.find((segment) => segment.id === 'court')).toMatchObject({
      column: 1,
      length: 2,
      lane: 1,
    })
    expect(segments.find((segment) => segment.id === 'après')).toMatchObject({
      column: 3,
      length: 2,
      lane: 1,
    })
  })

  it("vise le jour d'une touche, y compris au changement de mois et d'année", () => {
    expect(keyTarget('2026-12-31', 'ArrowRight', 'month')).toBe('2027-01-01')
    expect(keyTarget('2026-12-03', 'ArrowUp', 'month')).toBe('2026-11-26')
    expect(keyTarget('2026-12-10', 'Home', 'month')).toBe('2026-12-07')
    expect(keyTarget('2026-12-10', 'End', 'month')).toBe('2026-12-13')
    expect(keyTarget('2026-03-31', 'PageUp', 'month')).toBe('2026-02-28')
    expect(keyTarget('2026-12-10', 'PageDown', 'week')).toBe('2026-12-17')
    expect(keyTarget('2026-12-10', 'Enter', 'month')).toBeNull()
  })
})
