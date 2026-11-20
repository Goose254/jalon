// -- Imports bibliothèques --
import type { RefObject } from 'react'

// -- Imports internes --
import type { Epic, Roadmap, Version } from '@/types/releases/releases.types'

/** Échelle de la ligne de temps : trois mois ou un an visibles d'un coup */
export type RoadmapZoom = 'quarter' | 'year'

/** Période affichée : de mois entiers à partir du premier jour d'un mois */
export type RoadmapRange = {
  /** Premier jour du premier mois, `AAAA-MM-JJ` */
  start: string
  months: number
}

/** Où et comment un epic se dessine sur la ligne de temps ; les abscisses sont en mois depuis le début de la période */
export type EpicPlacement =
  | { kind: 'bar'; epic: Epic; x: number; width: number; inverted: boolean }
  | { kind: 'marker'; epic: Epic; x: number; which: 'start' | 'due' }
  | { kind: 'outside'; epic: Epic }

/** Epics rangés selon qu'ils ont une date ou non */
export type SplitEpics = {
  scheduled: Epic[]
  unscheduled: Epic[]
}

/** Versions rangées selon qu'elles ont une date de sortie ou non */
export type SplitVersions = {
  dated: Version[]
  undated: Version[]
}

/** Case d'un mois dans l'en-tête */
export type MonthCell = {
  /** Premier jour du mois */
  date: string
  /** Rang du mois depuis le début de la période */
  index: number
}

/** Année de l'en-tête : le rang de son premier mois et le nombre de mois qu'elle couvre */
export type YearSpan = {
  year: string
  index: number
  months: number
}

/** Repère de version sur la ligne de temps, avec la rangée où son étiquette se pose */
export type VersionFlag = {
  version: Version
  x: number
  lane: number
}

/** Ce que renvoie le hook de défilement de la ligne de temps */
export type TimelineScroll = {
  scrollRef: RefObject<HTMLDivElement | null>
  /** Ramène la vue sur aujourd'hui */
  toToday: () => void
}

/** Propriétés de la page de la feuille de route */
export type RoadmapViewProps = {
  projectId: string
  roadmap: Roadmap
}

/** Propriétés de la barre de réglages */
export type RoadmapToolbarProps = {
  zoom: RoadmapZoom
  onZoom: (zoom: RoadmapZoom) => void
  onToday: () => void
}

/** Propriétés de la ligne de temps */
export type TimelineProps = {
  projectId: string
  range: RoadmapRange
  zoom: RoadmapZoom
  placements: readonly EpicPlacement[]
  flags: readonly VersionFlag[]
  /** Nombre de rangées d'étiquettes de version */
  lanes: number
  today: string
  /** Élément qui défile, pour y ramener la vue à aujourd'hui */
  scrollRef: RefObject<HTMLDivElement | null>
}

/** Propriétés de l'en-tête de la ligne de temps */
export type TimelineHeaderProps = {
  range: RoadmapRange
  /** Position d'aujourd'hui en mois depuis le début de la période ; nulle quand elle est hors période */
  todayX: number | null
}

/** Propriétés d'une rangée de la ligne de temps */
export type TimelineRowProps = {
  projectId: string
  placement: EpicPlacement
}

/** Propriétés des repères de version */
export type VersionFlagsProps = {
  projectId: string
  flags: readonly VersionFlag[]
  lanes: number
}

/** Propriétés de la liste « à planifier » */
export type UnscheduledListProps = {
  projectId: string
  epics: readonly Epic[]
  versions: readonly Version[]
}

/** Propriétés de la vue en liste */
export type RoadmapListProps = {
  projectId: string
  roadmap: Roadmap
}
