// -- Imports bibliothèques --
import type {
  IssuePriority,
  RecurrenceAssignee,
  RecurrenceOutcome,
  RecurrenceProblem,
  RecurrenceReason,
  RecurrenceSchedule,
} from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '../identity/user-ref.js'
import type { JsonObject } from '../issues/issue.types.js'

/** Ce qu'une récurrence crée, et quand : les champs du formulaire. */
export type RecurrenceContent = {
  name: string
  typeId: string
  title: string
  description: JsonObject | null
  priority: IssuePriority
  labels: string[]
  assignee: RecurrenceAssignee
  dueDays: number | null
  schedule: RecurrenceSchedule
  waitForPrevious: boolean
}

/** Une récurrence telle que la base la garde. */
export type RecurrenceRecord = RecurrenceContent & {
  id: string
  projectId: string
  /** Le responsable et l'archivage du projet, dont dépend la création du ticket. */
  project: { leadId: string | null; archivedAt: Date | null }
  enabled: boolean
  nextRunAt: Date | null
  occurrences: number
  failures: number
  pausedAt: Date | null
  /** Le dernier ticket créé par le calendrier n'est pas terminé. */
  previousOpen: boolean
  createdAt: Date
}

/** Une ligne du journal ; `occurrence` est nulle pour une création demandée à la main. */
export type RecurrenceRunView = {
  id: string
  at: Date
  occurrence: Date | null
  outcome: RecurrenceOutcome
  reason: RecurrenceReason | null
  issue: { key: string; number: number } | null
}

/** Une récurrence telle que l'API la sert, avec ce qui l'empêche de créer son ticket et sa dernière occurrence. */
export type RecurrenceView = RecurrenceContent & {
  id: string
  enabled: boolean
  /** La personne que désigne `assignee`, pour l'afficher même après son départ ; nulle sinon. */
  assigneeUser: UserRef | null
  /** Nulle quand la récurrence est éteinte ou que son calendrier est terminé. */
  nextRunAt: Date | null
  occurrences: number
  /** Date de la mise en pause après trop d'échecs de suite ; nulle sinon. */
  pausedAt: Date | null
  problems: RecurrenceProblem[]
  lastRun: RecurrenceRunView | null
}

/** Ce qu'un passage écrit pour une récurrence, une seule fois : la condition porte sur `expected`. */
export type RecurrencePass = {
  id: string
  /** La prochaine occurrence lue avant le passage. */
  expected: Date
  /** L'occurrence traitée, la plus récente. */
  occurrence: Date
  /** Les occurrences plus anciennes, notées comme manquées. */
  missed: Date[]
  /** Occurrences échues, y compris celles que `missed` ne note plus. */
  elapsed: number
  next: Date | null
  now: Date
}
