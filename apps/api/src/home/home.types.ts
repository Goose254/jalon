// -- Imports bibliothèques --
import type { AvatarRef, HomeLayout, IssueStatusCategory, RecentKind } from '@jalon/shared'

// -- Imports internes --
import type { IssueFilter } from '../issues/issue-filter.js'
import type { IssuePreview } from '../issues/issue.types.js'
import type { NotificationView } from '../notifications/notification.types.js'

export type HomeStatus = { id: string; name: string; category: IssueStatusCategory }

type HomeProject = { projectId: string; projectKey: string; projectName: string }

/** Un ticket assigné à la personne, avec ce qu'il faut pour le classer : l'échéance et son retard. */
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

/** Un ticket suivi qui a changé depuis la dernière visite : le dernier changement. */
export type HomeWatched = HomeProject & {
  id: string
  key: string
  number: number
  title: string
  status: HomeStatus
  changedAt: string
  changedBy: { id: string; displayName: string; avatar: AvatarRef } | null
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

export type HomeRecent =
  | ({ kind: 'issue'; viewedAt: string } & Pick<
      HomeIssue,
      'id' | 'key' | 'number' | 'title' | 'status' | 'projectId' | 'projectKey' | 'projectName'
    >)
  | { kind: 'page'; viewedAt: string; id: string; title: string; spaceId: string; spaceKey: string }

/** La page d'accueil d'une personne : un bloc par question, chacun borné et limité à ce qu'elle lit. */
export type HomeView = {
  /** Fin de la visite précédente, qui borne « ce qui a changé » ; `null` à la première visite. */
  since: string | null
  assigned: { total: number; issues: HomeIssue[] }
  notifications: {
    unread: number
    pageMentions: number
    items: NotificationView[]
  }
  watched: { total: number; issues: HomeWatched[] }
  sprints: HomeSprint[]
  pages: { edited: HomePage[]; starred: PageStarred[] }
  recents: HomeRecent[]
  /** La disposition servie : celle du compte, sans les filtres qui ne sont plus visibles, ou celle d'origine. */
  layout: HomeLayout
  /** Vrai quand le compte a enregistré sa disposition. */
  customised: boolean
  /** Tickets assignés en retard ou à échéance d'ici `until` ; `null` quand le bloc n'est pas affiché. */
  due: { total: number; until: string; issues: HomeIssue[] } | null
  /** Les blocs de filtre enregistré de la disposition qui se lisent encore. */
  filters: HomeFilterBlock[]
}

/** Un filtre enregistré évalué pour l'accueil : son nom, son total et ses premiers tickets. */
export type HomeFilterBlock = {
  id: string
  name: string
  projectId: string | null
  query: IssueFilter
  total: number
  issues: IssuePreview[]
}

export type PageStarred = { id: string; title: string; spaceId: string; spaceKey: string }

export type RecentTarget = { kind: RecentKind; id: string }
