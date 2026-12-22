import { describe, expect, it } from 'vitest'

import { isoWeekOf, localDateIn, nextOccurrences } from '../src/index.js'
import type { RecurrenceFrequency, RecurrenceSchedule } from '../src/index.js'

const schedule = (
  frequency: RecurrenceFrequency,
  change: Partial<RecurrenceSchedule> = {},
): RecurrenceSchedule => ({
  frequency,
  hour: 9,
  timeZone: 'UTC',
  startDate: '2026-01-01',
  end: { kind: 'never' },
  ...change,
})

const next = (value: RecurrenceSchedule, after: string, limit: number, done?: number): string[] =>
  nextOccurrences(value, {
    after: new Date(after),
    limit,
    ...(done === undefined ? {} : { done }),
  }).map((date) => date.toISOString().replace(':00.000Z', 'Z'))

const DAILY: RecurrenceFrequency = { kind: 'daily', every: 1, workingDays: false }

describe('calendrier quotidien', () => {
  it.each<[string, RecurrenceSchedule, string, string[]]>([
    [
      'chaque jour, strictement après',
      schedule(DAILY),
      '2026-03-01T09:00:00Z',
      ['2026-03-02T09:00Z', '2026-03-03T09:00Z'],
    ],
    [
      'tous les trois jours depuis le premier jour',
      schedule({ kind: 'daily', every: 3, workingDays: false }),
      '2026-01-02T00:00:00Z',
      ['2026-01-04T09:00Z', '2026-01-07T09:00Z', '2026-01-10T09:00Z'],
    ],
    [
      'jours ouvrés : le week-end est sauté',
      schedule({ kind: 'daily', every: 1, workingDays: true }),
      '2026-01-01T10:00:00Z',
      ['2026-01-02T09:00Z', '2026-01-05T09:00Z', '2026-01-06T09:00Z'],
    ],
    [
      'tous les deux jours ouvrés, depuis un samedi',
      schedule({ kind: 'daily', every: 2, workingDays: true }, { startDate: '2026-01-03' }),
      '2026-01-03T00:00:00Z',
      [
        '2026-01-05T09:00Z',
        '2026-01-07T09:00Z',
        '2026-01-09T09:00Z',
        '2026-01-13T09:00Z',
        '2026-01-15T09:00Z',
        '2026-01-19T09:00Z',
      ],
    ],
    [
      'premier jour à venir',
      schedule(DAILY, { startDate: '2027-02-10' }),
      '2026-01-01T00:00:00Z',
      ['2027-02-10T09:00Z', '2027-02-11T09:00Z'],
    ],
    [
      'intervalle le plus long',
      schedule({ kind: 'daily', every: 365, workingDays: true }),
      '2026-01-01T10:00:00Z',
      ['2027-05-27T09:00Z'],
    ],
  ])('%s', (_name, value, after, expected) => {
    expect(next(value, after, expected.length)).toEqual(expected)
  })
})

describe('calendrier hebdomadaire', () => {
  it("compte les semaines par-dessus le changement d'année", () => {
    const value = schedule(
      { kind: 'weekly', every: 2, weekdays: [1, 4] },
      { startDate: '2026-12-16' },
    )

    // Semaine du 14 décembre (le lundi précède le premier jour), puis celles du 28 décembre et du 11 janvier.
    expect(next(value, '2026-12-01T00:00:00Z', 5)).toEqual([
      '2026-12-17T09:00Z',
      '2026-12-28T09:00Z',
      '2026-12-31T09:00Z',
      '2027-01-11T09:00Z',
      '2027-01-14T09:00Z',
    ])
  })

  it('compte la semaine du lundi au dimanche', () => {
    const value = schedule({ kind: 'weekly', every: 1, weekdays: [7] }, { startDate: '2026-01-05' })

    expect(next(value, '2026-01-05T00:00:00Z', 2)).toEqual([
      '2026-01-11T09:00Z',
      '2026-01-18T09:00Z',
    ])
  })
})

describe('calendrier mensuel', () => {
  it('ramène le 31 au dernier jour des mois courts', () => {
    const value = schedule({ kind: 'monthly', every: 1, day: 31 })

    expect(next(value, '2026-01-01T00:00:00Z', 5)).toEqual([
      '2026-01-31T09:00Z',
      '2026-02-28T09:00Z',
      '2026-03-31T09:00Z',
      '2026-04-30T09:00Z',
      '2026-05-31T09:00Z',
    ])
  })

  it.each<[RecurrenceFrequency, string]>([
    [{ kind: 'monthly', every: 1, day: 'last' }, '2028-02-29T09:00Z'],
    [{ kind: 'monthly', every: 1, day: 31 }, '2028-02-29T09:00Z'],
    [{ kind: 'monthly', every: 1, day: 30 }, '2028-02-29T09:00Z'],
    [{ kind: 'monthly', every: 1, day: 29 }, '2028-02-29T09:00Z'],
    [{ kind: 'monthly', every: 1, day: 28 }, '2028-02-28T09:00Z'],
  ])('suit février en année bissextile : %o', (frequency, expected) => {
    expect(next(schedule(frequency), '2028-02-01T00:00:00Z', 1)).toEqual([expected])
  })

  it('le dernier jour suit chaque mois', () => {
    const value = schedule({ kind: 'monthly', every: 1, day: 'last' })

    expect(next(value, '2027-01-31T09:00:00Z', 3)).toEqual([
      '2027-02-28T09:00Z',
      '2027-03-31T09:00Z',
      '2027-04-30T09:00Z',
    ])
  })

  it('compte les mois depuis celui du premier jour', () => {
    const value = schedule({ kind: 'monthly', every: 5, day: 15 }, { startDate: '2026-10-20' })

    // Le 15 octobre précède le premier jour.
    expect(next(value, '2026-01-01T00:00:00Z', 2)).toEqual([
      '2027-03-15T09:00Z',
      '2027-08-15T09:00Z',
    ])
  })
})

describe("changements d'heure", () => {
  it.each<[string, string, number, string, string[]]>([
    // Paris saute de 2 h à 3 h le 29 mars 2026, et répète 2 h le 25 octobre 2026.
    [
      "Paris, passage à l'heure d'été",
      'Europe/Paris',
      2,
      '2026-03-27T12:00:00Z',
      ['2026-03-28T01:00Z', '2026-03-29T01:00Z', '2026-03-30T00:00Z'],
    ],
    [
      "Paris, retour à l'heure d'hiver",
      'Europe/Paris',
      2,
      '2026-10-23T12:00:00Z',
      ['2026-10-24T00:00Z', '2026-10-25T00:00Z', '2026-10-26T01:00Z'],
    ],
    [
      "Paris, même heure locale de part et d'autre",
      'Europe/Paris',
      9,
      '2026-03-28T00:00:00Z',
      ['2026-03-28T08:00Z', '2026-03-29T07:00Z'],
    ],
    // New York saute de 2 h à 3 h le 8 mars 2026, et répète 1 h le 1er novembre 2026.
    [
      "New York, passage à l'heure d'été",
      'America/New_York',
      2,
      '2026-03-07T00:00:00Z',
      ['2026-03-07T07:00Z', '2026-03-08T07:00Z', '2026-03-09T06:00Z'],
    ],
    [
      "New York, retour à l'heure d'hiver",
      'America/New_York',
      1,
      '2026-10-31T00:00:00Z',
      ['2026-10-31T05:00Z', '2026-11-01T05:00Z', '2026-11-02T06:00Z'],
    ],
    [
      'Inde, décalage de cinq heures et demie',
      'Asia/Kolkata',
      0,
      '2026-06-01T00:00:00Z',
      ['2026-06-01T18:30Z', '2026-06-02T18:30Z'],
    ],
    // Lord Howe avance d'une demi-heure : 2 h n'existe pas le 4 octobre 2026, 2 h 30 la suit.
    [
      "Lord Howe, changement d'une demi-heure",
      'Australia/Lord_Howe',
      2,
      '2026-10-02T20:00:00Z',
      ['2026-10-03T15:30Z', '2026-10-04T15:00Z'],
    ],
  ])('%s', (_name, timeZone, hour, after, expected) => {
    expect(next(schedule(DAILY, { timeZone, hour }), after, expected.length)).toEqual(expected)
  })

  it("une heure répétée ne revient pas à sa seconde fois, ni une heure absente à l'heure qui suit", () => {
    const paris = schedule(DAILY, { timeZone: 'Europe/Paris', hour: 2 })

    expect(next(paris, '2026-10-25T00:00:00Z', 1)).toEqual(['2026-10-26T01:00Z'])
    expect(next(paris, '2026-03-29T01:00:00Z', 1)).toEqual(['2026-03-30T00:00Z'])
  })
})

describe('fin du calendrier', () => {
  it('par date, dernier jour inclus', () => {
    const value = schedule(DAILY, { end: { kind: 'date', date: '2026-01-03' } })

    expect(next(value, '2026-01-01T09:00:00Z', 5)).toEqual([
      '2026-01-02T09:00Z',
      '2026-01-03T09:00Z',
    ])
    expect(next(value, '2026-01-03T09:00:00Z', 5)).toEqual([])
  })

  it('par date, dans le fuseau de la récurrence', () => {
    const value = schedule(DAILY, {
      timeZone: 'America/New_York',
      hour: 23,
      end: { kind: 'date', date: '2026-01-02' },
    })

    expect(next(value, '2026-01-02T12:00:00Z', 5)).toEqual(['2026-01-03T04:00Z'])
  })

  it('par nombre, moins les occurrences déjà passées', () => {
    const value = schedule(DAILY, { end: { kind: 'count', count: 3 } })

    expect(next(value, '2026-01-01T00:00:00Z', 5)).toHaveLength(3)
    expect(next(value, '2026-01-01T00:00:00Z', 5, 2)).toEqual(['2026-01-01T09:00Z'])
    expect(next(value, '2026-01-01T00:00:00Z', 5, 3)).toEqual([])
    expect(next(value, '2026-01-01T00:00:00Z', 5, 7)).toEqual([])
  })
})

describe('dates locales', () => {
  it.each([
    ['2026-01-01', 1],
    ['2026-12-31', 53],
    ['2027-01-03', 53],
    ['2027-01-04', 1],
    ['2024-12-30', 1],
    ['2026-06-15', 25],
  ])('%s est en semaine %i', (date, week) => {
    expect(isoWeekOf(date)).toBe(week)
  })

  it('lit la date dans le fuseau', () => {
    const instant = new Date('2026-12-31T23:30:00Z')

    expect(localDateIn(instant, 'Europe/Paris')).toBe('2027-01-01')
    expect(localDateIn(instant, 'America/New_York')).toBe('2026-12-31')
  })
})
