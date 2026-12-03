// -- Imports bibliothèques --
import type { IssueStatusCategory, ReportMetric, SprintState, VersionState } from '@jalon/shared'

// -- Imports internes --
import type { CumulativeFlow } from './engine/cumulative-flow.js'
import type { CycleTime } from './engine/cycle-time.js'
import type { Day } from './engine/days.js'
import type { ProgressDay, ScopeChange } from './engine/progress-series.js'

/** Ce que le projet permet de mesurer : les listes qui alimentent les choix, et si chaque rapport a des données. */
export type ReportsIndex = {
  available: boolean
  sprints: {
    id: string
    name: string
    state: SprintState
    startedAt: string | null
    completedAt: string | null
  }[]
  versions: { id: string; name: string; state: VersionState }[]
  hasIssues: boolean
}

export type BurndownReport = {
  sprint: {
    id: string
    name: string
    state: SprintState
    startDate: Day | null
    endDate: Day | null
  }
  metric: ReportMetric
  committed: number
  days: ProgressDay[]
  changes: ScopeChange[]
  /** Vrai quand la lecture de l'historique a été coupée à la borne de lignes. */
  truncated: boolean
}

export type VelocityReport = {
  sprints: {
    id: string
    name: string
    completedAt: string
    committed: { issues: number; points: number }
    completed: { issues: number; points: number }
  }[]
  average: { committedPoints: number; completedPoints: number } | null
}

export type FlowReport = {
  from: Day
  to: Day
  group: 'category' | 'status'
} & CumulativeFlow

export type CycleReport = { from: Day; to: Day; truncated: boolean } & CycleTime

export type VersionReport = {
  version: {
    id: string
    name: string
    state: VersionState
    startDate: Day | null
    releaseDate: Day | null
  }
  metric: ReportMetric
  from: Day
  to: Day
  /** Vrai quand la période a été ramenée à la durée maximale. */
  clipped: boolean
  days: ProgressDay[]
  changes: ScopeChange[]
  /** Tickets de la version qui ne sont pas terminés, `REMAINING_MAX` au plus ; `remainingTotal` les compte tous. */
  remaining: { key: string; number: number; title: string; status: string; points: number | null }[]
  remainingTotal: number
  truncated: boolean
}

export type StatusRef = { id: string; name: string; category: IssueStatusCategory }
