// -- Imports bibliothèques --
import type {
  FlowGroup,
  IssueStatusCategory,
  ReportMetric,
  SprintState,
  VersionState,
} from '@jalon/shared'

export type ReportsIndex = {
  available: boolean
  hasIssues: boolean
  sprints: {
    id: string
    name: string
    state: SprintState
    startedAt: string | null
    completedAt: string | null
  }[]
  versions: { id: string; name: string; state: VersionState }[]
}

export type ProgressDay = {
  date: string
  scope: number | null
  done: number | null
  remaining: number | null
  ideal: number | null
}

export type ScopeChange = {
  date: string
  added: number
  removed: number
  addedWeight: number
  removedWeight: number
  estimate: number
}

export type Burndown = {
  sprint: {
    id: string
    name: string
    state: SprintState
    startDate: string | null
    endDate: string | null
  }
  metric: ReportMetric
  committed: number
  days: ProgressDay[]
  changes: ScopeChange[]
  truncated: boolean
}

export type VelocitySprint = {
  id: string
  name: string
  completedAt: string
  committed: { issues: number; points: number }
  completed: { issues: number; points: number }
}

export type Velocity = {
  sprints: VelocitySprint[]
  average: { committedPoints: number; completedPoints: number } | null
}

export type FlowSeries = { key: string; name: string; category: IssueStatusCategory | null }

export type FlowDay = { date: string; counts: number[]; total: number }

export type CumulativeFlow = {
  from: string
  to: string
  group: FlowGroup
  series: FlowSeries[]
  days: FlowDay[]
}

export type CyclePoint = { key: string; title: string; finishedAt: string; days: number }

export type CycleBin = { from: number; to: number; count: number }

export type CycleTime = {
  from: string
  to: string
  truncated: boolean
  stats: {
    count: number
    median: number | null
    p85: number | null
    min: number | null
    max: number | null
  }
  points: CyclePoint[]
  distribution: CycleBin[]
  withoutStart: number
}

export type VersionReport = {
  version: {
    id: string
    name: string
    state: VersionState
    startDate: string | null
    releaseDate: string | null
  }
  metric: ReportMetric
  from: string
  to: string
  clipped: boolean
  days: ProgressDay[]
  changes: ScopeChange[]
  remaining: { key: string; number: number; title: string; status: string; points: number | null }[]
  remainingTotal: number
  truncated: boolean
}

/** Paramètres d'une période. */
export type ReportRange = { from: string; to: string }
