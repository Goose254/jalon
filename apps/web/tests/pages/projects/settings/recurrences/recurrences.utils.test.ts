import { describe, expect, it } from 'vitest'

import i18n from '@/i18n'
import {
  blankDraft,
  draftOf,
  templatePatch,
} from '@/pages/projects/settings/recurrences/recurrences.draft'
import type {
  RecurrenceDraft,
  RecurrenceT,
  ScheduleDraft,
} from '@/pages/projects/settings/recurrences/recurrences.types'
import {
  changeOf,
  errorsOf,
  inputOf,
  scheduleOf,
} from '@/pages/projects/settings/recurrences/recurrences.utils'
import { parseRecurrence } from '@/schemas/recurrences/recurrences.schemas'
import { TYPE_ID, recurrence } from '@tests/pages/projects/settings/recurrences/recurrenceFixtures'

const t = i18n.getFixedT('fr', 'projectSettings') as unknown as RecurrenceT

const draft = (change: Partial<RecurrenceDraft> = {}): RecurrenceDraft => ({
  ...blankDraft(TYPE_ID, 'Europe/Paris'),
  name: 'Sauvegarde',
  title: 'Vérifier',
  ...change,
})

const schedule = (change: Partial<ScheduleDraft>): ScheduleDraft => ({
  ...draft().schedule,
  startDate: '2026-12-01',
  ...change,
})

describe('formulaire d une récurrence', () => {
  it('lit chaque sorte de calendrier', () => {
    expect(scheduleOf(schedule({}))).toMatchObject({
      frequency: { kind: 'weekly', every: 1, weekdays: [1] },
      hour: 9,
      timeZone: 'Europe/Paris',
      end: { kind: 'never' },
    })
    expect(
      scheduleOf(schedule({ kind: 'daily', every: '3', workingDays: true }))?.frequency,
    ).toEqual({ kind: 'daily', every: 3, workingDays: true })
    expect(scheduleOf(schedule({ kind: 'monthly', day: 'last' }))?.frequency).toEqual({
      kind: 'monthly',
      every: 1,
      day: 'last',
    })
    expect(scheduleOf(schedule({ every: '' }))).toBeNull()
    expect(scheduleOf(schedule({ weekdays: [] }))).toBeNull()
  })

  it('un formulaire complet n a pas d erreur, et tout ce que le schéma refuse en a une', () => {
    expect(errorsOf(t, draft())).toEqual({})
    const fields = (change: Partial<RecurrenceDraft>): string[] =>
      Object.keys(errorsOf(t, draft(change)))

    expect(
      fields({ name: ' ', title: '', typeId: '', dueDays: '400', assigneeTo: 'user' }),
    ).toEqual(['name', 'type', 'title', 'person', 'dueDays'])
    for (const [change, field] of [
      [{ every: '53' }, 'every'],
      [{ every: '1.5' }, 'every'],
      [{ weekdays: [] }, 'weekdays'],
      [{ timeZone: 'Mars/Olympus' }, 'timeZone'],
      [{ startDate: '' }, 'startDate'],
      [{ endKind: 'date', endDate: '2026-11-30' }, 'endDate'],
      [{ endKind: 'count', endCount: '0' }, 'count'],
    ] as const satisfies readonly [Partial<ScheduleDraft>, string][]) {
      const value: ScheduleDraft = schedule({ ...change } as Partial<ScheduleDraft>)
      expect(scheduleOf(value), field).toBeNull()
      expect(fields({ schedule: value })).toEqual([field])
    }
  })

  it('une récurrence relue puis renvoyée telle quelle ne change rien', () => {
    const { schedule: base } = parseRecurrence(recurrence())
    for (const change of [
      {},
      { schedule: { ...base, end: { kind: 'count', count: 4 } } },
      { schedule: { ...base, frequency: { kind: 'monthly', every: 2, day: 31 } } },
    ]) {
      const served = parseRecurrence(recurrence(change))
      const read = draftOf(served)
      const value = scheduleOf(read.schedule)
      expect(value).not.toBeNull()
      expect(changeOf(inputOf(read, value!), served)).toEqual({})
      expect(changeOf(inputOf({ ...read, dueDays: '' }, value!), served)).toEqual({ dueDays: null })
    }
  })

  it('recopie le contenu d un modèle', () => {
    expect(
      templatePatch({
        id: 'm1',
        name: 'Anomalie',
        summary: '',
        typeId: TYPE_ID,
        titlePrefix: '[Bug] ',
        description: null,
        priority: null,
        labels: ['qa'],
        isDefault: false,
        position: 0,
      }),
    ).toEqual({
      typeId: TYPE_ID,
      title: '[Bug] ',
      description: { document: null, empty: true },
      priority: 'medium',
      labels: ['qa'],
    })
  })
})
