// -- Imports bibliothèques --
import {
  RECURRENCE_COUNT_MAX,
  RECURRENCE_DUE_DAYS_MAX,
  RECURRENCE_EVERY_MAX,
  isTimeZone,
  recurrenceScheduleSchema,
  type RecurrenceAssignee,
  type RecurrenceSchedule,
} from '@jalon/shared'

// -- Imports internes --
import type {
  RecurrenceDraft,
  RecurrenceErrors,
  RecurrenceT,
  ScheduleDraft,
} from '@/pages/projects/settings/recurrences/recurrences.types'
import type { Recurrence, RecurrenceInput } from '@/types/recurrences/recurrences.types'

/** Nombre entier saisi, ou NaN : les bornes sont celles des schémas partagés. */
const whole = (text: string): number =>
  /^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN

const within = (text: string, min: number, max: number): boolean => {
  const value: number = whole(text)

  return value >= min && value <= max
}

/** Le calendrier saisi, relu par le schéma partagé ; nul tant qu'il est incomplet. */
export const scheduleOf = (draft: ScheduleDraft): RecurrenceSchedule | null => {
  const every: number = whole(draft.every)
  const parsed = recurrenceScheduleSchema.safeParse({
    frequency:
      draft.kind === 'daily'
        ? { kind: draft.kind, every, workingDays: draft.workingDays }
        : draft.kind === 'weekly'
          ? { kind: draft.kind, every, weekdays: draft.weekdays }
          : { kind: draft.kind, every, day: draft.day === 'last' ? 'last' : whole(draft.day) },
    hour: whole(draft.hour),
    timeZone: draft.timeZone,
    startDate: draft.startDate,
    end:
      draft.endKind === 'never'
        ? { kind: 'never' }
        : draft.endKind === 'date'
          ? { kind: 'date', date: draft.endDate }
          : { kind: 'count', count: whole(draft.endCount) },
  })

  return parsed.success ? parsed.data : null
}

const scheduleErrors = (t: RecurrenceT, draft: ScheduleDraft): RecurrenceErrors => {
  const max: number = RECURRENCE_EVERY_MAX[draft.kind]

  return {
    ...(within(draft.every, 1, max) ? {} : { every: t('recurrences.validation.every', { max }) }),
    ...(draft.kind === 'weekly' && draft.weekdays.length === 0
      ? { weekdays: t('recurrences.validation.weekdays') }
      : {}),
    ...(isTimeZone(draft.timeZone) ? {} : { timeZone: t('recurrences.validation.timeZone') }),
    ...(draft.startDate === '' ? { startDate: t('recurrences.validation.startDate') } : {}),
    ...(draft.endKind === 'date' && (draft.endDate === '' || draft.endDate < draft.startDate)
      ? { endDate: t('recurrences.validation.endDate') }
      : {}),
    ...(draft.endKind === 'count' && !within(draft.endCount, 1, RECURRENCE_COUNT_MAX)
      ? { count: t('recurrences.validation.count', { max: RECURRENCE_COUNT_MAX }) }
      : {}),
  }
}

/** Messages des champs à corriger ; vide quand le formulaire est complet. */
export const errorsOf = (t: RecurrenceT, draft: RecurrenceDraft): RecurrenceErrors => ({
  ...(draft.name.trim() === '' ? { name: t('recurrences.validation.name') } : {}),
  ...(draft.typeId === '' ? { type: t('recurrences.validation.type') } : {}),
  ...(draft.title.trim() === '' ? { title: t('recurrences.validation.title') } : {}),
  ...(draft.description.document === null && !draft.description.empty
    ? { description: t('recurrences.validation.description') }
    : {}),
  ...(draft.assigneeTo === 'user' && draft.assignee === null
    ? { person: t('recurrences.validation.person') }
    : {}),
  ...(draft.dueDays.trim() === '' || within(draft.dueDays, 0, RECURRENCE_DUE_DAYS_MAX)
    ? {}
    : { dueDays: t('recurrences.validation.dueDays', { max: RECURRENCE_DUE_DAYS_MAX }) }),
  ...scheduleErrors(t, draft.schedule),
})

const assigneeOf = ({ assigneeTo, assignee }: RecurrenceDraft): RecurrenceAssignee =>
  assigneeTo === 'user' ? { to: 'user', userId: assignee?.id ?? '' } : { to: assigneeTo }

/** Corps d'API d'un formulaire sans erreur. */
export const inputOf = (draft: RecurrenceDraft, schedule: RecurrenceSchedule): RecurrenceInput => ({
  name: draft.name.trim(),
  typeId: draft.typeId,
  title: draft.title.trim(),
  description: draft.description.empty ? null : draft.description.document,
  priority: draft.priority,
  labels: draft.labels,
  assignee: assigneeOf(draft),
  dueDays: draft.dueDays.trim() === '' ? null : whole(draft.dueDays),
  schedule,
  waitForPrevious: draft.waitForPrevious,
})

/** Ce qui change entre le formulaire et la récurrence servie ; vide quand rien ne change. */
export const changeOf = (
  input: RecurrenceInput,
  recurrence: Recurrence,
): Partial<RecurrenceInput> =>
  Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]: [string, unknown]): boolean =>
        JSON.stringify(value) !== JSON.stringify(recurrence[key as keyof RecurrenceInput]),
    ),
  )
