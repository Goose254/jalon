// -- Imports internes --
import type {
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
