import { describe, expect, it } from 'vitest'

import { dayRange, utcDayOf } from '../../../src/reports/engine/days.js'
import { computeProgress } from '../../../src/reports/engine/progress-series.js'
import type { ProgressInput, ProgressIssue } from '../../../src/reports/engine/progress-series.js'

const at = (day: string, time = '10:00:00'): Date => new Date(`2026-11-${day}T${time}.000Z`)

const TODO = 's-todo'
const PROGRESS = 's-progress'
const DONE = 's-done'

/*
 * Sprint du 2 au 6 novembre, démarré le 2 à 09:00 avec A (5), B (3), C (2) et E (1).
 *   03 : C sort du sprint ; l'estimation de E passe de 1 à 3.
 *   04 : D (8 points) entre dans le sprint ; A est terminé.
 *   05 : l'estimation de D passe de 8 à 5 ; E est terminé.
 *   06 : B est terminé ; E est rouvert.
 */
const issues = (): ProgressIssue[] => [
  {
    id: 'a',
    key: 'T-1',
    initiallyIn: true,
    membership: [],
    status: [{ at: at('04'), before: TODO, after: DONE }],
    currentStatusId: DONE,
    points: [],
    currentPoints: 5,
  },
  {
    id: 'b',
    key: 'T-2',
    initiallyIn: true,
    membership: [],
    status: [{ at: at('06'), before: PROGRESS, after: DONE }],
    currentStatusId: DONE,
    points: [],
    currentPoints: 3,
  },
  {
    id: 'c',
    key: 'T-3',
    initiallyIn: true,
    membership: [{ at: at('03'), before: true, after: false }],
    status: [],
    currentStatusId: TODO,
    points: [],
    currentPoints: 2,
  },
  {
    id: 'd',
    key: 'T-4',
    initiallyIn: false,
    membership: [{ at: at('04'), before: false, after: true }],
    status: [],
    currentStatusId: PROGRESS,
    points: [{ at: at('05'), before: 8, after: 5 }],
    currentPoints: 5,
  },
  {
    id: 'e',
    key: 'T-5',
    initiallyIn: true,
    membership: [],
    status: [
      { at: at('05'), before: PROGRESS, after: DONE },
      { at: at('06', '15:00:00'), before: DONE, after: PROGRESS },
    ],
    currentStatusId: PROGRESS,
    points: [{ at: at('03'), before: 1, after: 3 }],
    currentPoints: 3,
  },
]

const input = (over: Partial<ProgressInput> = {}): ProgressInput => ({
  issues: issues(),
  metric: 'points',
  doneStatusIds: new Set([DONE]),
  origin: at('02', '09:00:00'),
  ignoreRemovalsFrom: null,
  from: '2026-11-02',
  to: '2026-11-06',
  asOf: '2026-11-06',
  idealEnd: '2026-11-06',
  dayOf: utcDayOf,
  ...over,
})

describe('avancement par jour (burndown)', () => {
  it('suit la portée, le terminé et le reste en points, avec les changements de portée', () => {
    const series = computeProgress(input())

    expect(series.committed).toBe(11)
    expect(
      series.days.map((day) => [day.date, day.scope, day.done, day.remaining, day.ideal]),
    ).toEqual([
      ['2026-11-02', 11, 0, 11, 11],
      ['2026-11-03', 11, 0, 11, 8.3],
      ['2026-11-04', 19, 5, 14, 5.5],
      ['2026-11-05', 16, 8, 8, 2.8],
      ['2026-11-06', 16, 8, 8, 0],
    ])
    expect(series.changes).toEqual([
      { date: '2026-11-03', added: 0, removed: 1, addedWeight: 0, removedWeight: 2, estimate: 2 },
      { date: '2026-11-04', added: 1, removed: 0, addedWeight: 8, removedWeight: 0, estimate: 0 },
      { date: '2026-11-05', added: 0, removed: 0, addedWeight: 0, removedWeight: 0, estimate: -3 },
    ])
  })

  it('compte les tickets quand la mesure est le nombre de tickets ; une estimation ne change rien', () => {
    const series = computeProgress(input({ metric: 'issues' }))

    expect(series.committed).toBe(4)
    expect(series.days.map((day) => [day.scope, day.done, day.remaining])).toEqual([
      [4, 0, 4],
      [3, 0, 3],
      [4, 1, 3],
      [4, 2, 2],
      [4, 2, 2],
    ])
    expect(
      series.changes.map((change) => [change.date, change.added, change.removed, change.estimate]),
    ).toEqual([
      ['2026-11-03', 0, 1, 0],
      ['2026-11-04', 1, 0, 0],
    ])
  })

  it('laisse vides les jours à venir et garde la droite idéale', () => {
    const series = computeProgress(input({ asOf: '2026-11-04' }))

    expect(series.days.slice(3).map((day) => [day.scope, day.remaining, day.ideal])).toEqual([
      [null, null, 2.8],
      [null, null, 0],
    ])
  })

  it('ne prend pas le report des tickets non terminés à la clôture pour une sortie de portée', () => {
    const closing = at('06', '17:00:00')
    const carried = issues().map((issue) =>
      issue.id === 'e'
        ? {
            ...issue,
            membership: [{ at: new Date(closing.getTime() - 5000), before: true, after: false }],
          }
        : issue,
    )
    const withClosing = computeProgress(
      input({ issues: carried, ignoreRemovalsFrom: new Date(closing.getTime() - 60_000) }),
    )
    const naive = computeProgress(input({ issues: carried }))

    expect(withClosing.days.at(-1)).toMatchObject({ scope: 16, done: 8, remaining: 8 })
    expect(naive.days.at(-1)).toMatchObject({ scope: 13, remaining: 5 })
    expect(withClosing.changes.some((change) => change.date === '2026-11-06')).toBe(false)
  })

  it("ignore l'appartenance antérieure à l'origine : la photo de départ la résume", () => {
    const early = issues().map((issue) =>
      issue.id === 'a'
        ? {
            ...issue,
            membership: [{ at: at('01'), before: false, after: true }],
            initiallyIn: false,
          }
        : issue,
    )
    const series = computeProgress(input({ issues: early }))

    // A n'était pas dans la photo de départ et l'événement d'avant l'origine est ignoré : il n'entre jamais.
    expect(series.committed).toBe(6)
    expect(series.days[0]?.scope).toBe(6)
  })

  it('une journée se termine à minuit dans le fuseau de la personne', () => {
    const paris = (date: Date): string =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(date)
    const lateEvening = [
      {
        ...issues()[0]!,
        status: [{ at: new Date('2026-11-03T23:30:00.000Z'), before: TODO, after: DONE }],
      },
    ]
    const utc = computeProgress(
      input({ issues: lateEvening, to: '2026-11-04', asOf: '2026-11-04' }),
    )
    const local = computeProgress(
      input({ issues: lateEvening, to: '2026-11-04', asOf: '2026-11-04', dayOf: paris }),
    )

    expect(utc.days.map((day) => day.done)).toEqual([0, 5, 5])
    // 23:30 UTC est déjà le 4 à Paris : le ticket est terminé le 4 et non le 3.
    expect(local.days.map((day) => day.done)).toEqual([0, 0, 5])
    expect(dayRange('2026-11-02', '2026-11-04')).toHaveLength(3)
  })
})
