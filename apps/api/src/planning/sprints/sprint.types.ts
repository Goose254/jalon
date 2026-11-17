// -- Imports bibliothèques --
import type { SprintState } from '@jalon/shared'

/** Tickets d'un sprint et leurs points, au total et parmi ceux qui sont dans un statut terminé. */
export type SprintTotals = {
  issues: number
  points: number
  doneIssues: number
  donePoints: number
}

/** Un sprint tel que les routes le servent. */
export type SprintView = {
  id: string
  name: string
  goal: string
  state: SprintState
  /** Place parmi les sprints planifiés. */
  position: number
  /** Dates au format `AAAA-MM-JJ`. */
  startDate: string | null
  endDate: string | null
  startedAt: Date | null
  completedAt: Date | null
  totals: SprintTotals
}

/** Un ticket du rapport : ce qu'il valait au démarrage et à la clôture. */
export type SprintReportIssue = {
  /** `null` quand le ticket a été supprimé depuis. */
  issueId: string | null
  key: string
  title: string
  points: number | null
  /** Vrai quand le ticket était dans le sprint au démarrage. */
  committed: boolean
  /** Vrai quand le ticket était dans le sprint à la clôture ; faux s'il en est sorti entre-temps. */
  present: boolean
  /** Vrai quand le ticket était terminé à la clôture. */
  done: boolean
}

export type SprintTally = { issues: number; points: number }

/** Le rapport d'un sprint clos, lu dans les photos prises au démarrage et à la clôture. */
export type SprintReport = {
  sprint: SprintView
  committed: SprintTally
  completed: SprintTally
  /** Présents à la clôture sans être terminés : ils ont changé de destination. */
  carriedOver: SprintTally
  /** Présents à la clôture mais pas au démarrage. */
  added: SprintTally
  /** Présents au démarrage mais plus à la clôture. */
  removed: SprintTally
  issues: SprintReportIssue[]
  /** Nombre de tickets au-delà de ceux listés. */
  beyond: number
}
