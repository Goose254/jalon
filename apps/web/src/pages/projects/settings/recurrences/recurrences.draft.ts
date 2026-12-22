// -- Imports bibliothèques --
import { localDateIn, type RecurrenceSchedule } from '@jalon/shared'

// -- Imports internes --
import type {
  RecurrenceDraft,
  ScheduleDraft,
} from '@/pages/projects/settings/recurrences/recurrences.types'
import type { Recurrence } from '@/types/recurrences/recurrences.types'
import type { IssueTemplate } from '@/types/templates/templates.types'

/** Formulaire vide : chaque lundi à 9 h, à partir d'aujourd'hui dans le fuseau de l'instance. */
export const blankDraft = (typeId: string, timeZone: string): RecurrenceDraft => ({
  name: '',
  typeId,
  title: '',
  description: { document: null, empty: true },
  priority: 'medium',
  labels: [],
  assigneeTo: 'nobody',
  assignee: null,
  dueDays: '',
  waitForPrevious: false,
  schedule: {
    kind: 'weekly',
    every: '1',
    workingDays: false,
    weekdays: [1],
    day: '1',
    hour: '9',
    timeZone,
    startDate: localDateIn(new Date(), timeZone),
    endKind: 'never',
    endDate: '',
    endCount: '10',
  },
})

const scheduleDraft = (schedule: RecurrenceSchedule, blank: ScheduleDraft): ScheduleDraft => {
  const { frequency, end } = schedule

  return {
    ...blank,
    kind: frequency.kind,
    every: String(frequency.every),
    ...(frequency.kind === 'daily' ? { workingDays: frequency.workingDays } : {}),
    ...(frequency.kind === 'weekly' ? { weekdays: frequency.weekdays } : {}),
    ...(frequency.kind === 'monthly' ? { day: String(frequency.day) } : {}),
    hour: String(schedule.hour),
    timeZone: schedule.timeZone,
    startDate: schedule.startDate,
    endKind: end.kind,
    ...(end.kind === 'date' ? { endDate: end.date } : {}),
    ...(end.kind === 'count' ? { endCount: String(end.count) } : {}),
  }
}

/** Formulaire d'une récurrence existante ; `name` remplace son nom (copie). */
export const draftOf = (
  recurrence: Recurrence,
  name: string = recurrence.name,
): RecurrenceDraft => ({
  name,
  typeId: recurrence.typeId,
  title: recurrence.title,
  description: { document: recurrence.description, empty: recurrence.description === null },
  priority: recurrence.priority,
  labels: recurrence.labels,
  assigneeTo: recurrence.assignee.to,
  assignee: recurrence.assigneeUser,
  dueDays: recurrence.dueDays === null ? '' : String(recurrence.dueDays),
  waitForPrevious: recurrence.waitForPrevious,
  schedule: scheduleDraft(recurrence.schedule, blankDraft('', 'UTC').schedule),
})

/** Ce qu'un modèle recopie dans le formulaire, une fois : rien ne garde le lien avec lui. */
export const templatePatch = (template: IssueTemplate): Partial<RecurrenceDraft> => ({
  typeId: template.typeId,
  title: template.titlePrefix,
  description: { document: template.description, empty: template.description === null },
  priority: template.priority ?? 'medium',
  labels: template.labels,
})
