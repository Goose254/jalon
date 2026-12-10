// -- Imports internes --
import type {
  HomeFilterBlock,
  HomeIssue,
  HomeNotification,
  HomePage,
  HomeRecent,
  HomeSprint,
  HomeStarred,
  HomeWatched,
} from '@/types/overview/home.types'

export type AssignedBlockProps = { total: number; issues: readonly HomeIssue[] }

export type NotificationsBlockProps = {
  unread: number
  pageMentions: number
  items: readonly HomeNotification[]
}

export type WatchedBlockProps = {
  total: number
  issues: readonly HomeWatched[]
  since: string | null
}

export type SprintsBlockProps = { sprints: readonly HomeSprint[] }

export type PagesBlockProps = { edited: readonly HomePage[]; starred: readonly HomeStarred[] }

export type RecentsBlockProps = { recents: readonly HomeRecent[] }

/** Le bloc des échéances ; nul tant que le bloc ajouté n'est pas enregistré. */
export type DueBlockProps = {
  due: { total: number; until: string; issues: readonly HomeIssue[] } | null
}

/** Un bloc de filtre enregistré ; `block` est nul tant que le bloc ajouté n'est pas enregistré, ou quand le filtre ne se lit plus. */
export type FilterBlockProps = { name: string; block: HomeFilterBlock | null; pending: boolean }
