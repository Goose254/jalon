// -- Imports bibliothèques --
// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type {
  Announcements,
  DragCancelEvent,
  DragEndEvent,
  DragMoveEvent,
  DragStartEvent,
  SensorDescriptor,
  SensorOptions,
} from '@dnd-kit/core'
import type { EpicColor } from '@jalon/shared'

// -- Imports internes --
import type { BoardFiltersState, BoardMoveVariables } from '@/hooks/planning/types'
import type { IssueType } from '@/types/issues/definitions.types'
import type { UserRef } from '@/types/issues/issues.types'
import type { Board, BoardColumn, BoardLaneMode } from '@/types/planning/board.types'
import type { PlanningIssue } from '@/types/planning/planning.types'

/** Ligne du tableau : un groupe de cartes réparties dans les colonnes */
export type BoardLane = {
  /** Clé stable : `all`, `none` ou l'identifiant de l'epic ou de la personne */
  key: string
  /** Titre de la ligne ; vide pour l'ensemble sans regroupement */
  label: string
  /** Couleur de l'epic d'une ligne par epic ; absente pour les autres lignes */
  epicColor?: EpicColor | null
  /** Cartes de la ligne par identifiant de statut, dans l'ordre du rang */
  cards: Record<string, PlanningIssue[]>
  count: number
}

/** Textes des lignes sans valeur */
export type LaneLabels = {
  noEpic: string
  unassigned: string
}

/** État d'un glisser en cours, lu par les colonnes et les cellules mais jamais par une carte */
export type BoardDragState = {
  activeId: string | null
  /** Statut de la colonne d'origine de la carte tenue */
  fromStatusId: string | null
  /** Statuts atteignables ; nul tant que la réponse n'est pas arrivée */
  allowed: ReadonlySet<string> | null
  /** Vrai quand un classement dans la colonne d'origine est permis */
  canReorder: boolean
  /** Statut de la colonne survolée */
  overStatus: string | null
  /** Carte survolée et côté de la future place : `before` ou `after` */
  overCard: string | null
  overSide: 'before' | 'after'
}

/** Propriétés de la barre de filtres du tableau */
export type BoardToolbarProps = {
  state: BoardFiltersState
  types: readonly IssueType[]
  people: readonly UserRef[]
  epics: readonly { id: string; key: string; title: string }[]
}

/** Propriétés du bouton « Filtres » d'un téléphone et du panneau qu'il ouvre */
export type BoardFiltersSheetProps = {
  /** Nombre de filtres actifs, hors recherche */
  count: number
  /** Champs du panneau */
  children: ReactNode
}

/** Propriétés de l'en-tête du sprint actif */
export type SprintBannerProps = {
  board: Board
  projectId: string
  canManage: boolean
}

/** Propriétés de la grille des colonnes */
export type BoardGridProps = {
  projectId: string
  columns: readonly BoardColumn[]
  lanes: readonly BoardLane[]
  mode: BoardLaneMode
  pendingId: string | null
  drag: BoardDragState
  onMove: (issue: PlanningIssue) => void
  done: DoneWindow
}

/** Propriétés d'une ligne du tableau */
export type BoardLaneViewProps = Omit<BoardGridProps, 'lanes' | 'mode' | 'done'> & {
  lane: BoardLane
  /** Vrai quand les cartes sont regroupées : la ligne a son titre et se replie */
  grouped: boolean
}

/** Ce que la colonne terminée sait des tickets qu'elle replie : la fenêtre, la date limite et le droit d'archiver */
export type DoneWindow = {
  windowDays: number
  doneBefore: string
  canArchive: boolean
}

/** Propriétés de l'en-tête d'une colonne */
export type ColumnHeaderProps = {
  projectId: string
  column: BoardColumn
  done: DoneWindow
}

/** Propriétés de la ligne des tickets terminés repliés */
export type OlderDoneProps = DoneWindow & {
  projectId: string
  column: BoardColumn
}

/** Propriétés d'une cellule : les cartes d'une colonne dans une ligne */
export type LaneCellProps = {
  projectId: string
  laneKey: string
  /** Titre de la ligne, qui nomme la cellule quand elle n'est pas une colonne entière */
  laneLabel: string
  column: BoardColumn
  issues: readonly PlanningIssue[]
  /** Vrai quand la cellule est une colonne entière, annoncée comme une région */
  landmark: boolean
  pendingId: string | null
  drag: BoardDragState
  onMove: (issue: PlanningIssue) => void
}

/** Propriétés de la carte déplaçable */
export type IssueCardProps = {
  issue: PlanningIssue
  projectId: string
  pending: boolean
  /** Vrai quand la colonne de la carte ne reçoit rien pendant le glisser */
  blocked: boolean
  /** Côté de la barre de dépôt montrée sur la carte, pendant un glisser entre colonnes */
  drop: 'before' | 'after' | null
  onMove: (issue: PlanningIssue) => void
}

/** Propriétés du contenu d'une carte */
export type CardBodyProps = {
  issue: PlanningIssue
  projectId: string
  pending: boolean
  onMove?: (issue: PlanningIssue) => void
}

/** Propriétés de la fenêtre « Déplacer » */
export type MoveDialogProps = {
  projectId: string
  issue: PlanningIssue | null
  columns: readonly BoardColumn[]
  onClose: () => void
  onChoose: (issue: PlanningIssue, statusId: string) => void
}

/** Réglages du glisser-déposer du tableau */
export type UseBoardDndOptions = {
  projectId: string
  columns: readonly BoardColumn[]
  /** Vrai quand un classement dans une colonne est permis */
  canReorder: boolean
  /** Appelé au dépôt d'une carte sur une place permise ; `byKeyboard` dit si le geste vient du clavier */
  onDrop: (move: BoardMoveVariables, byKeyboard: boolean) => void
}

/** Ce que le glisser-déposer rend à l'onglet du tableau */
export type UseBoardDnd = {
  sensors: SensorDescriptor<SensorOptions>[]
  drag: BoardDragState
  /** Carte tenue, pour son aperçu */
  held: PlanningIssue | null
  announcements: Announcements
  /** Consigne lue aux lecteurs d'écran pour prendre une carte */
  instructions: string
  handlers: {
    onDragStart: (event: DragStartEvent) => void
    onDragMove: (event: DragMoveEvent) => void
    onDragEnd: (event: DragEndEvent) => void
    onDragCancel: (event: DragCancelEvent) => void
  }
}
