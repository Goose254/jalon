// -- Imports bibliothèques --
import type { AvatarRef, EpicColor, IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { VersionView } from '../versions/version.types.js'

/** Les enfants d'un epic par catégorie de statut, et les points de l'ensemble. */
export type EpicProgress = {
  total: number
  todo: number
  inProgress: number
  done: number
  points: { total: number; done: number }
}

export type EpicView = {
  id: string
  key: string
  number: number
  title: string
  /** Couleur de la pastille de l'epic ; nulle pour la pastille neutre. */
  epicColor: EpicColor | null
  /** Compteur d'écritures de l'epic : une modification depuis la liste le reprend. */
  version: number
  status: { id: string; name: string; category: IssueStatusCategory }
  assignee: { id: string; displayName: string; avatar: AvatarRef } | null
  /** Dates au format `AAAA-MM-JJ`. */
  startDate: string | null
  dueDate: string | null
  progress: EpicProgress
}

export type EpicPage = {
  epics: EpicView[]
  /** Epics du projet, au-delà de la limite compris. */
  total: number
  beyond: number
}

export type RoadmapView = EpicPage & { versions: VersionView[] }
