import { describe, expect, it } from 'vitest'

import { MAX_MONTHS, MIN_MONTHS } from '@/pages/projects/roadmap/roadmap.constants'
import {
  buildRange,
  monthCells,
  placeEpic,
  splitEpics,
  splitVersions,
  versionFlags,
  xOf,
  yearSpans,
} from '@/pages/projects/roadmap/roadmap.utils'
import type { Epic, Version } from '@/types/releases/releases.types'

const epic = (number: number, startDate: string | null, dueDate: string | null): Epic => ({
  id: `e${number}`,
  key: `ALP-${number}`,
  number,
  title: `Epic ${number}`,
  epicColor: null,
  version: 1,
  status: { id: 's', name: 'À faire', category: 'todo' },
  assignee: null,
  startDate,
  dueDate,
  progress: { total: 0, todo: 0, inProgress: 0, done: 0, points: { total: 0, done: 0 } },
})

const version = (id: string, name: string, releaseDate: string | null): Version => ({
  id,
  name,
  description: '',
  startDate: null,
  releaseDate,
  state: 'unreleased',
  releasedAt: null,
  totals: { issues: 0, points: 0, doneIssues: 0, donePoints: 0 },
})

const RANGE = { start: '2026-01-01', months: 12 }

describe('buildRange', () => {
  it('couvre les dates et aujourd hui, sur au moins une année', () => {
    const range = buildRange(['2026-03-10', '2026-05-02'], '2026-04-15')

    expect(range.start).toBe('2026-03-01')
    expect(range.months).toBe(MIN_MONTHS)
  })

  it('s étend aux dates lointaines au-delà de l année', () => {
    const range = buildRange(['2026-01-15', '2027-06-20'], '2026-04-15')

    expect(range).toEqual({ start: '2026-01-01', months: 18 })
  })

  it('se resserre autour d aujourd hui quand les dates sont très éloignées', () => {
    const range = buildRange(['2010-01-01', '2040-12-31'], '2026-11-17')

    expect(range.months).toBe(MAX_MONTHS)
    const first = Number(range.start.slice(0, 4)) * 12 + Number(range.start.slice(5, 7)) - 1
    const today = 2026 * 12 + 10
    expect(first).toBeLessThanOrEqual(today)
    expect(first + range.months - 1).toBeGreaterThanOrEqual(today)
  })

  it('ignore une date invalide et se contente d aujourd hui sans date', () => {
    expect(buildRange([null, 'bientôt'], '2026-11-17')).toEqual({ start: '2026-11-01', months: 12 })
  })
})

describe('xOf', () => {
  it('place un jour dans son mois, début de mois à zéro', () => {
    expect(xOf('2026-01-01', RANGE)).toBe(0)
    expect(xOf('2026-02-01', RANGE)).toBe(1)
    expect(xOf('2026-02-15', RANGE)).toBeCloseTo(1 + 14 / 28)
    expect(xOf('2024-03-01', { start: '2024-01-01', months: 12 })).toBe(2)
  })
})

describe('placeEpic', () => {
  it('dessine une barre du premier au dernier jour, jour d échéance compris', () => {
    const placed = placeEpic(epic(1, '2026-02-01', '2026-02-28'), RANGE)

    expect(placed.kind).toBe('bar')
    if (placed.kind === 'bar') {
      expect(placed.x).toBe(1)
      expect(placed.width).toBeCloseTo(1)
      expect(placed.inverted).toBe(false)
    }
  })

  it('dessine un repère quand une seule date existe', () => {
    expect(placeEpic(epic(2, '2026-03-10', null), RANGE)).toMatchObject({
      kind: 'marker',
      which: 'start',
    })
    expect(placeEpic(epic(3, null, '2026-03-10'), RANGE)).toMatchObject({
      kind: 'marker',
      which: 'due',
    })
  })

  it('marque une barre inversée quand le début suit l échéance, sans la perdre', () => {
    const placed = placeEpic(epic(4, '2026-05-10', '2026-03-10'), RANGE)

    expect(placed).toMatchObject({ kind: 'bar', inverted: true })
    if (placed.kind === 'bar') {
      expect(placed.x).toBeCloseTo(2 + 9 / 31)
    }
  })

  it('coupe une barre qui dépasse la période et laisse de côté ce qui est hors période', () => {
    const cut = placeEpic(epic(5, '2025-10-01', '2026-02-28'), RANGE)

    expect(cut).toMatchObject({ kind: 'bar', x: 0 })
    expect(placeEpic(epic(6, '2030-01-01', '2030-02-01'), RANGE).kind).toBe('outside')
    expect(placeEpic(epic(7, '2030-01-01', null), RANGE).kind).toBe('outside')
    expect(placeEpic(epic(8, null, null), RANGE).kind).toBe('outside')
  })

  it('garde une barre visible pour un epic d un seul jour', () => {
    const placed = placeEpic(epic(9, '2026-06-15', '2026-06-15'), RANGE)

    expect(placed.kind === 'bar' && placed.width > 0.05).toBe(true)
  })
})

describe('splitEpics et splitVersions', () => {
  it('range les epics datés du plus tôt au plus tard, puis ceux sans date', () => {
    const { scheduled, unscheduled } = splitEpics([
      epic(3, null, null),
      epic(2, null, '2026-02-01'),
      epic(1, '2026-01-05', null),
      epic(4, null, null),
    ])

    expect(scheduled.map((item) => item.number)).toEqual([1, 2])
    expect(unscheduled.map((item) => item.number)).toEqual([3, 4])
  })

  it('range les versions par date de sortie, celles sans date à part', () => {
    const { dated, undated } = splitVersions([
      version('b', 'B', '2026-05-01'),
      version('c', 'C', null),
      version('a', 'A', '2026-03-01'),
    ])

    expect(dated.map((item) => item.id)).toEqual(['a', 'b'])
    expect(undated.map((item) => item.id)).toEqual(['c'])
  })
})

describe('en-tête et repères', () => {
  it('compte les mois et regroupe les années', () => {
    const range = { start: '2026-11-01', months: 4 }

    expect(monthCells(range).map((cell) => cell.date)).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ])
    expect(yearSpans(range)).toEqual([
      { year: '2026', index: 0, months: 2 },
      { year: '2027', index: 2, months: 2 },
    ])
  })

  it('range sur une autre rangée les noms de version qui se chevauchent', () => {
    const { flags, lanes } = versionFlags(
      [
        version('a', 'Version A', '2026-03-01'),
        version('b', 'Version B', '2026-03-03'),
        version('c', 'Version C', '2026-09-01'),
        version('d', 'Sans date', null),
        version('e', 'Hors période', '2031-01-01'),
      ],
      RANGE,
      4,
    )

    expect(flags.map((flag) => [flag.version.id, flag.lane])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ])
    expect(lanes).toBe(2)
  })
})
