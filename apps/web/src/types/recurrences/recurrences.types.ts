// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type {
  IssuePriority,
  RecurrenceAssignee,
  RecurrenceOutcome,
  RecurrenceProblem,
  RecurrenceReason,
  RecurrenceSchedule,
} from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '@/types/issues/issues.types'

/** Une occurrence au journal : quand, ce qu'elle a donné, et son ticket */
export type RecurrenceRun = {
  id: string
  at: string
  /** Instant prévu par le calendrier ; nul pour une création à la demande */
  occurrence: string | null
  outcome: RecurrenceOutcome
  /** Motif court d'une occurrence sans ticket */
  reason: RecurrenceReason | null
  issue: { key: string; number: number } | null
}

/** Corps de création d'une récurrence : le ticket à créer et son calendrier */
export type RecurrenceInput = {
  name: string
  typeId: string
  title: string
  description: Document | null
  priority: IssuePriority
  labels: string[]
  assignee: RecurrenceAssignee
  /** Échéance en jours après la création ; nulle pour aucune */
  dueDays: number | null
  schedule: RecurrenceSchedule
  /** Détermine si une occurrence est sautée tant que le ticket précédent n'est pas terminé */
  waitForPrevious: boolean
}

/** Récurrence d'un projet, telle que l'API la sert */
export type Recurrence = RecurrenceInput & {
  id: string
  enabled: boolean
  /** La personne que désigne `assignee` ; nulle pour un autre choix */
  assigneeUser: UserRef | null
  /** Nulle quand la récurrence est éteinte ou que son calendrier est terminé */
  nextRunAt: string | null
  /** Occurrences échues, avec ou sans ticket */
  occurrences: number
  /** Date de la mise en pause après trop d'échecs de suite */
  pausedAt: string | null
  /** Ce qui l'empêche de créer son ticket : elle est « à corriger » */
  problems: RecurrenceProblem[]
  lastRun: RecurrenceRun | null
}

/** Variables de la modification d'une récurrence */
export type UpdateRecurrenceInput = {
  id: string
  change: Partial<RecurrenceInput>
}

/** Variables de l'activation d'une récurrence */
export type RecurrenceEnabledInput = {
  id: string
  enabled: boolean
}

/** Ticket créé à la demande */
export type CreatedTicket = {
  key: string
  number: number
}
