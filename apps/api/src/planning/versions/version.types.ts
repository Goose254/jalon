// -- Imports bibliothèques --
import type { IssueStatusCategory, VersionState } from '@jalon/shared'

/** Tickets d'une version et leurs points, au total et parmi ceux qui sont dans un statut terminé. */
export type VersionTotals = {
  issues: number
  points: number
  doneIssues: number
  donePoints: number
}

/** Une version telle que les routes la servent. */
export type VersionView = {
  id: string
  name: string
  description: string
  /** Dates au format `AAAA-MM-JJ`. */
  startDate: string | null
  releaseDate: string | null
  state: VersionState
  releasedAt: Date | null
  totals: VersionTotals
}

/** Un ticket du résumé d'une version. */
export type VersionSummaryIssue = {
  id: string
  key: string
  number: number
  title: string
  points: number | null
  status: { id: string; name: string; category: IssueStatusCategory }
}

/** Les tickets d'une version regroupés par type, avec ce qui dépasse la limite par groupe. */
export type VersionSummary = {
  version: VersionView
  /** Vrai quand un lien GitLab actif du projet crée la publication GitLab à la livraison. */
  gitlabReleaseSync: boolean
  groups: {
    type: { id: string; name: string; icon: string; color: string; isEpic: boolean }
    total: number
    points: number
    issues: VersionSummaryIssue[]
    beyond: number
  }[]
}
