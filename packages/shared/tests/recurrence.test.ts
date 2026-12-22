import { describe, expect, it } from 'vitest'

import {
  ISSUE_TITLE_MAX,
  RECURRENCE_COUNT_MAX,
  recurrenceScheduleSchema,
  renderRecurrenceTitle,
  storedRecurrenceScheduleSchema,
} from '../src/index.js'

const base = {
  frequency: { kind: 'daily', every: 1, workingDays: false },
  hour: 9,
  timeZone: 'Europe/Paris',
  startDate: '2026-01-01',
  end: { kind: 'never' },
}

const valid = (change: Record<string, unknown>): boolean =>
  recurrenceScheduleSchema.safeParse({ ...base, ...change }).success

describe("calendrier d'une récurrence", () => {
  it('accepte chaque sorte de calendrier et de fin', () => {
    expect(valid({})).toBe(true)
    expect(valid({ frequency: { kind: 'weekly', every: 52, weekdays: [1, 7] } })).toBe(true)
    expect(valid({ frequency: { kind: 'monthly', every: 24, day: 31 } })).toBe(true)
    expect(valid({ frequency: { kind: 'monthly', every: 1, day: 'last' } })).toBe(true)
    expect(valid({ end: { kind: 'date', date: '2026-01-01' } })).toBe(true)
    expect(valid({ end: { kind: 'count', count: RECURRENCE_COUNT_MAX } })).toBe(true)
  })

  it.each([
    [{ frequency: { kind: 'daily', every: 0, workingDays: false } }],
    [{ frequency: { kind: 'daily', every: 366, workingDays: false } }],
    [{ frequency: { kind: 'weekly', every: 1, weekdays: [] } }],
    [{ frequency: { kind: 'weekly', every: 1, weekdays: [1, 1] } }],
    [{ frequency: { kind: 'weekly', every: 1, weekdays: [8] } }],
    [{ frequency: { kind: 'weekly', every: 53, weekdays: [1] } }],
    [{ frequency: { kind: 'monthly', every: 25, day: 1 } }],
    [{ frequency: { kind: 'monthly', every: 1, day: 32 } }],
    [{ hour: 24 }],
    [{ hour: 9.5 }],
    [{ timeZone: 'Mars/Olympus' }],
    [{ startDate: '2026-02-30' }],
    [{ end: { kind: 'date', date: '2025-12-31' } }],
    [{ end: { kind: 'count', count: 0 } }],
    [{ end: { kind: 'count', count: RECURRENCE_COUNT_MAX + 1 } }],
    [{ cron: '* * * * *' }],
  ])('refuse %o', (change) => {
    expect(valid(change)).toBe(false)
  })

  it('range les jours de la semaine', () => {
    const parsed = recurrenceScheduleSchema.parse({
      ...base,
      frequency: { kind: 'weekly', every: 1, weekdays: [5, 1, 3] },
    })

    expect(parsed.frequency).toMatchObject({ weekdays: [1, 3, 5] })
  })

  it('relit un calendrier enregistré dont le fuseau a disparu', () => {
    expect(
      storedRecurrenceScheduleSchema.safeParse({ ...base, timeZone: 'Mars/Olympus' }).success,
    ).toBe(true)
  })
})

describe("titre d'un ticket récurrent", () => {
  const at = new Date('2026-12-31T23:30:00Z')

  it.each([
    ['Sauvegarde du {date}', 'fr', 'Sauvegarde du 01/01/2027'],
    ['Revue semaine {semaine}', 'fr', 'Revue semaine 53'],
    ['Review week {week}', 'en', 'Review week 53'],
    ['Bilan {mois} {annee}', 'fr', 'Bilan janvier 2027'],
    ['Report {month} {year}', 'en', 'Report January 2027'],
    ['{mois} et {month}', 'fr', 'janvier et janvier'],
    ['{jour} {Date} {} {date', 'fr', '{jour} {Date} {} {date'],
    ['{{date}}', 'fr', '{01/01/2027}'],
    ['{constructor}', 'fr', '{constructor}'],
  ] as const)('%s (%s) donne %s', (template, language, expected) => {
    expect(renderRecurrenceTitle(template, at, 'Europe/Paris', language)).toBe(expected)
  })

  it('lit la date dans le fuseau de la récurrence', () => {
    expect(renderRecurrenceTitle('{date}', at, 'America/New_York', 'en')).toBe('31/12/2026')
  })

  it('reste sous la longueur maximale sans couper un caractère', () => {
    const long = `${'a'.repeat(ISSUE_TITLE_MAX - 11)}{date}`
    const emoji = `${'a'.repeat(ISSUE_TITLE_MAX - 1)}\u{1F600}`

    expect(renderRecurrenceTitle(long, at, 'UTC', 'fr')).toHaveLength(ISSUE_TITLE_MAX - 1)
    expect(renderRecurrenceTitle(`${long}{date}`, at, 'UTC', 'fr')).toHaveLength(ISSUE_TITLE_MAX)
    expect(renderRecurrenceTitle(emoji, at, 'UTC', 'fr')).toBe('a'.repeat(ISSUE_TITLE_MAX - 1))
  })
})
