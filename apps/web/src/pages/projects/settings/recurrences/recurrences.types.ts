// -- Imports bibliothèques --
import type {
  IssuePriority,
  Language,
  RecurrenceAssigneeTarget,
  RecurrenceEndKind,
  RecurrenceFrequencyKind,
  RecurrenceSchedule,
} from '@jalon/shared'
import type { TFunction } from 'i18next'

// -- Imports internes --
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import type { UserRef } from '@/types/issues/issues.types'
import type { Recurrence, RecurrenceRun } from '@/types/recurrences/recurrences.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Traduction que lit la phrase d'un calendrier */
export type RecurrenceT = TFunction<'projectSettings'>

/** Calendrier en cours de saisie : chaque paramètre a sa valeur de champ, même quand la fréquence ne s'en sert pas */
export type ScheduleDraft = {
  kind: RecurrenceFrequencyKind
  every: string
  workingDays: boolean
  weekdays: number[]
  /** Jour du mois, ou `last` */
  day: string
  hour: string
  timeZone: string
  startDate: string
  endKind: RecurrenceEndKind
  endDate: string
  endCount: string
}

/** Valeurs du formulaire d'une récurrence */
export type RecurrenceDraft = {
  name: string
  typeId: string
  title: string
  description: EditorSnapshot
  priority: IssuePriority
  labels: string[]
  assigneeTo: RecurrenceAssigneeTarget
  assignee: UserRef | null
  /** Vide pour aucune échéance */
  dueDays: string
  waitForPrevious: boolean
  schedule: ScheduleDraft
}

/** Champ du formulaire qui porte un message : clé sous `recurrences.validation` */
export type RecurrenceField =
  | 'name'
  | 'title'
  | 'type'
  | 'description'
  | 'person'
  | 'dueDays'
  | 'every'
  | 'weekdays'
  | 'timeZone'
  | 'startDate'
  | 'endDate'
  | 'count'

/** Messages de validation par champ, déjà traduits */
export type RecurrenceErrors = Partial<Record<RecurrenceField, string>>

/** Cible de la boîte d'édition : une récurrence à modifier ou à dupliquer */
export type RecurrenceTarget = { kind: 'edit' | 'duplicate'; recurrence: Recurrence }

/** Propriétés de la liste des récurrences */
export type RecurrencesTableProps = {
  recurrences: Recurrence[]
  busy: boolean
  onToggle: (recurrence: Recurrence) => void
  onEdit: (recurrence: Recurrence) => void
  onDuplicate: (recurrence: Recurrence) => void
  onRunNow: (recurrence: Recurrence) => void
  onRuns: (recurrence: Recurrence) => void
  onDelete: (recurrence: Recurrence) => void
}

/** Propriétés de la boîte d'ajout, de modification ou de copie */
export type RecurrenceDialogProps = {
  projectId: string
  target: RecurrenceTarget | null
  /** Types du projet qu'une récurrence peut créer */
  types: readonly IssueType[]
  /** Fuseau et langue de l'instance */
  defaults: { timeZone: string; language: Language }
  opened: boolean
  onClose: () => void
}

/** Propriétés communes des blocs du formulaire */
export type RecurrenceFieldsProps = {
  draft: RecurrenceDraft
  errors: RecurrenceErrors
  onChange: (patch: Partial<RecurrenceDraft>) => void
}

/** Propriétés des champs du ticket à créer */
export type TicketFieldsProps = RecurrenceFieldsProps & {
  projectId: string
  types: readonly IssueType[]
}

/** Propriétés du choix d'un modèle à recopier */
export type TemplateCopyProps = {
  projectId: string
  onCopy: (patch: Partial<RecurrenceDraft>) => void
}

/** Propriétés des champs du calendrier */
export type ScheduleFieldsProps = {
  schedule: ScheduleDraft
  errors: RecurrenceErrors
  onChange: (patch: Partial<ScheduleDraft>) => void
}

/** Propriétés de l'aperçu d'un calendrier */
export type SchedulePreviewProps = {
  /** Nul tant que la saisie est incomplète */
  schedule: RecurrenceSchedule | null
  /** Occurrences déjà passées, pour une fin par nombre */
  done: number
  title: string
  language: Language
}

/** Propriétés de la boîte de suppression d'une récurrence */
export type DeleteRecurrenceDialogProps = {
  projectId: string
  recurrence: Recurrence | null
  opened: boolean
  onClose: () => void
}

/** Propriétés du journal d'une récurrence */
export type RecurrenceRunsDialogProps = DeleteRecurrenceDialogProps

/** Propriétés du résultat d'une occurrence */
export type RunOutcomeProps = {
  run: RecurrenceRun
}
