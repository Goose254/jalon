// -- Imports bibliothèques --
import type { AvatarRef, HomeLayout, IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { IssueFilters } from '@/types/issues/issues.types'

export type HomeStatus = { id: string; name: string; category: IssueStatusCategory }

type HomeProject = { projectId: string; projectKey: string; projectName: string }

/** Un ticket assigné à la personne, non terminé. */
export type HomeIssue = HomeProject & {
  id: string
  key: string
  number: number
  title: string
  priority: string
  status: HomeStatus
  dueDate: string | null
  overdue: boolean
}

/** Un ticket suivi qui a changé depuis la dernière visite. */
export type HomeWatched = HomeProject & {
  id: string
  key: string
  number: number
  title: string
  status: HomeStatus
  changedAt: string
  changedBy: { id: string; displayName: string; avatar?: AvatarRef } | null
  field: string
}

export type HomeSprint = HomeProject & {
  id: string
  name: string
  startDate: string | null
  endDate: string | null
  totals: { issues: number; points: number; doneIssues: number; donePoints: number }
}

export type HomePage = {
  id: string
  title: string
  spaceId: string
  spaceKey: string
  spaceName: string
  updatedAt: string
}

export type HomeStarred = { id: string; title: string; spaceId: string; spaceKey: string }

export type HomeNotification = {
  id: string
  kind: 'assigned' | 'mentioned' | 'comment' | 'status_changed' | 'automation'
  issue: { key: string; title: string; projectId: string; number: number }
  actor: { id: string; displayName: string } | null
  createdAt: string
  read: boolean
}

export type HomeRecent =
  | ({
      kind: 'issue'
      viewedAt: string
      id: string
      key: string
      number: number
      title: string
      status: HomeStatus
    } & HomeProject)
  | { kind: 'page'; viewedAt: string; id: string; title: string; spaceId: string; spaceKey: string }

/** La page d'accueil : un bloc par question, chacun limité à ce que la personne lit. */
export type Home = {
  since: string | null
  assigned: { total: number; issues: HomeIssue[] }
  notifications: { unread: number; pageMentions: number; items: HomeNotification[] }
  watched: { total: number; issues: HomeWatched[] }
  sprints: HomeSprint[]
  pages: { edited: HomePage[]; starred: HomeStarred[] }
  recents: HomeRecent[]
  /** Disposition servie : celle du compte sans les filtres qui ne se lisent plus, ou celle d'origine. */
  layout: HomeLayout
  /** Vrai quand le compte a enregistré sa disposition. */
  customised: boolean
  /** Tickets assignés en retard ou à échéance d'ici `until` ; nul quand le bloc n'est pas affiché. */
  due: { total: number; until: string; issues: HomeIssue[] } | null
  filters: HomeFilterBlock[]
}

/** Un ticket d'un bloc de filtre enregistré. */
export type HomeFilterIssue = {
  id: string
  key: string
  number: number
  title: string
  projectId: string
  status: HomeStatus
}

/** Un filtre enregistré évalué pour l'accueil : son nom, son total et ses premiers tickets. */
export type HomeFilterBlock = {
  id: string
  name: string
  projectId: string | null
  query: IssueFilters
  total: number
  issues: HomeFilterIssue[]
}

/** Cible d'une consultation à noter. */
export type RecentTarget = { kind: 'issue' | 'page'; id: string }
