import type { RecurrenceFrequency, RecurrenceSchedule } from '@jalon/shared'
import { beforeAll, describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import { recurrenceSentence } from '@/pages/projects/settings/recurrences/recurrences.sentence'
import type { RecurrenceT } from '@/pages/projects/settings/recurrences/recurrences.types'

const sentence = (
  language: 'fr' | 'en',
  frequency: RecurrenceFrequency,
  change: Partial<RecurrenceSchedule> = {},
): string =>
  recurrenceSentence(i18n.getFixedT(language, 'projectSettings') as unknown as RecurrenceT, {
    frequency,
    hour: 9,
    timeZone: 'Europe/Paris',
    startDate: '2026-01-01',
    end: { kind: 'never' },
    ...change,
  })

// L'anglais se charge à la demande.
beforeAll(() => i18n.loadLanguages('en'))

describe('phrase d un calendrier', () => {
  it.each<[RecurrenceFrequency, string, string]>([
    [{ kind: 'daily', every: 1, workingDays: false }, 'Tous les jours', 'Every day'],
    [{ kind: 'daily', every: 3, workingDays: false }, 'Tous les 3 jours', 'Every 3 days'],
    [{ kind: 'daily', every: 1, workingDays: true }, 'Tous les jours ouvrés', 'Every working day'],
    [
      { kind: 'daily', every: 2, workingDays: true },
      'Tous les 2 jours ouvrés',
      'Every 2 working days',
    ],
    [{ kind: 'weekly', every: 1, weekdays: [1] }, 'Tous les lundis', 'Every Monday'],
    [
      { kind: 'weekly', every: 1, weekdays: [1, 3, 5] },
      'Tous les lundis, mercredis et vendredis',
      'Every Monday, Wednesday and Friday',
    ],
    [
      { kind: 'weekly', every: 2, weekdays: [1, 4] },
      'Toutes les 2 semaines, le lundi et le jeudi',
      'Every 2 weeks on Monday and Thursday',
    ],
    [{ kind: 'monthly', every: 1, day: 1 }, 'Le 1er de chaque mois', 'On day 1 of every month'],
    [{ kind: 'monthly', every: 3, day: 15 }, 'Tous les 3 mois, le 15', 'Every 3 months on day 15'],
    [
      { kind: 'monthly', every: 1, day: 'last' },
      'Le dernier jour du mois',
      'On the last day of the month',
    ],
    [
      { kind: 'monthly', every: 2, day: 'last' },
      'Tous les 2 mois, le dernier jour',
      'Every 2 months on the last day',
    ],
  ])('%o', (frequency, fr, en) => {
    expect(sentence('fr', frequency)).toBe(`${fr} à 9 h (Europe/Paris)`)
    expect(sentence('en', frequency)).toBe(`${en} at 9:00 (Europe/Paris)`)
  })

  it('dit la fin du calendrier', () => {
    const daily: RecurrenceFrequency = { kind: 'daily', every: 1, workingDays: false }

    expect(sentence('fr', daily, { end: { kind: 'date', date: '2026-12-31' } })).toBe(
      "Tous les jours à 9 h (Europe/Paris), jusqu'au 31/12/2026",
    )
    expect(sentence('fr', daily, { end: { kind: 'count', count: 12 } })).toBe(
      'Tous les jours à 9 h (Europe/Paris), 12 fois',
    )
    expect(sentence('en', daily, { end: { kind: 'count', count: 1 } })).toBe(
      'Every day at 9:00 (Europe/Paris), once',
    )
  })
})
