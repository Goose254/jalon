// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { UserRef } from '@/types/issues/issues.types'
import type { PlanningTotals } from '@/types/releases/releases.types'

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
  /** Dates au format `AAAA-MM-JJ`. */
  startDate: string | null
  endDate: string | null
  /** Jours jusqu'à la fin prévue ; négatif une fois la fin passée, nul sans date de fin. */
  daysLeft: number | null
  totals: PlanningTotals
}

export type OverviewVersion = {
  id: string
  name: string
  releaseDate: string | null
  totals: PlanningTotals
}

/** Un ticket non terminé dont l'échéance est passée ou proche. */
export type OverviewDueIssue = {
  id: string
  key: string
  number: number
  title: string
  dueDate: string
  overdue: boolean
  status: { id: string; name: string; category: IssueStatusCategory }
}

export type OverviewDue = {
  overdue: number
  soon: number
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
  assignee: string | null
}

export type OverviewStalled = {
  days: number
  /** Jour `AAAA-MM-JJ` : les tickets dont le dernier changement le précède. */
  before: string
  count: number
  issues: OverviewStalledIssue[]
}

export type OverviewWorkload = {
  assignees: { assignee: UserRef; count: number }[]
  unassigned: number
  others: number
}

/** Le tableau de bord de l'aperçu d'un projet : tickets actifs seulement, `today` dans le fuseau de l'instance. */
export type ProjectOverview = {
  today: string
  sprintsEnabled: boolean
  statuses: OverviewStatus[]
  categories: Record<IssueStatusCategory, number>
  sprint: OverviewSprint | null
  due: OverviewDue
  stalled: OverviewStalled
  version: OverviewVersion | null
  workload: OverviewWorkload
}
