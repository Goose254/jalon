// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { Day } from './engine/days.js'
import type { UserRef } from '../identity/user-ref.js'

/** Tickets d'un sprint ou d'une version et leurs points, au total et parmi ceux d'un statut terminé. */
export type OverviewTotals = {
  issues: number
  points: number
  doneIssues: number
  donePoints: number
}

/** Un statut du workflow et ses tickets actifs. */
export type OverviewStatus = {
  id: string
  name: string
  category: IssueStatusCategory
  count: number
}

export type OverviewSprint = {
  id: string
  name: string
  startDate: Day | null
  endDate: Day | null
  /** Jours de la date du jour à la fin prévue ; négatif une fois la fin passée, nul sans date de fin. */
  daysLeft: number | null
  totals: OverviewTotals
}

export type OverviewVersion = {
  id: string
  name: string
  releaseDate: Day | null
  totals: OverviewTotals
}

/** Un ticket non terminé dont l'échéance est passée ou proche. */
export type OverviewDueIssue = {
  id: string
  key: string
  number: number
  title: string
  dueDate: Day
  overdue: boolean
  status: { id: string; name: string; category: IssueStatusCategory }
}

export type OverviewDue = {
  /** Échéance avant aujourd'hui. */
  overdue: number
  /** Échéance d'aujourd'hui à dans `OVERVIEW_SOON_DAYS` jours inclus. */
  soon: number
  /** Les premiers par échéance : les retards d'abord. */
  issues: OverviewDueIssue[]
}

/** Un ticket en cours sans changement depuis le seuil. */
export type OverviewStalledIssue = {
  id: string
  key: string
  number: number
  title: string
  /** Instant du dernier changement, ISO 8601. */
  updatedAt: string
  status: { id: string; name: string; category: IssueStatusCategory }
  /** Nom d'affichage du responsable ; nul sans responsable. */
  assignee: string | null
}

export type OverviewStalled = {
  /** Jours sans changement qui font stagner un ticket en cours. */
  days: number
  /** Les tickets dont le dernier changement précède ce jour, à 00:00 UTC. */
  before: Day
  count: number
  /** Les plus anciens sans changement d'abord. */
  issues: OverviewStalledIssue[]
}

export type OverviewWorkload = {
  /** Les comptes les plus chargés en tickets non terminés, du plus chargé au moins chargé. */
  assignees: { assignee: UserRef; count: number }[]
  unassigned: number
  /** Tickets des comptes au-delà de ceux listés. */
  others: number
}

/** Le tableau de bord d'un projet : tickets actifs seulement, comptés dans le fuseau de l'instance. */
export type ProjectOverview = {
  today: Day
  sprintsEnabled: boolean
  statuses: OverviewStatus[]
  categories: Record<IssueStatusCategory, number>
  /** Le sprint actif ; nul sans sprint actif ou quand le projet ne planifie pas par sprints. */
  sprint: OverviewSprint | null
  due: OverviewDue
  stalled: OverviewStalled
  version: OverviewVersion | null
  workload: OverviewWorkload
}
