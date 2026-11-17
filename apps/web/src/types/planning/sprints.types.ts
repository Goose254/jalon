// -- Imports bibliothèques --
import type { SprintState } from '@jalon/shared'

/** Tickets d'un sprint et leurs points, au total et parmi ceux qui sont terminés */
export type SprintTotals = {
  issues: number
  points: number
  doneIssues: number
  donePoints: number
}

/** Sprint tel que l'API le sert */
export type Sprint = {
  id: string
  name: string
  goal: string
  state: SprintState
  /** Place parmi les sprints planifiés */
  position: number
  /** Dates au format `AAAA-MM-JJ` */
  startDate: string | null
  endDate: string | null
  startedAt: string | null
  completedAt: string | null
  totals: SprintTotals
}

/** Liste des sprints d'un projet */
export type SprintList = {
  enabled: boolean
  sprints: Sprint[]
}

/** Champs d'un sprint que la personne saisit */
export type SprintInput = {
  name: string
  goal: string
  startDate: string | null
  endDate: string | null
}

/** Destination des tickets non terminés à la clôture : `backlog` ou l'identifiant d'un sprint planifié */
export type CompleteDestination = string

/** Tickets et points comptés dans le rapport */
export type SprintTally = {
  issues: number
  points: number
}

/** Un ticket du rapport d'un sprint clos */
export type SprintReportIssue = {
  /** Nul quand le ticket a été supprimé depuis */
  issueId: string | null
  key: string
  title: string
  points: number | null
  /** Le ticket était dans le sprint au démarrage */
  committed: boolean
  /** Le ticket était dans le sprint à la clôture */
  present: boolean
  /** Le ticket était terminé à la clôture */
  done: boolean
}

/** Rapport d'un sprint clos */
export type SprintReport = {
  sprint: Sprint
  committed: SprintTally
  completed: SprintTally
  carriedOver: SprintTally
  added: SprintTally
  removed: SprintTally
  issues: SprintReportIssue[]
  /** Tickets au-delà de ceux listés */
  beyond: number
}
