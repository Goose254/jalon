// -- Imports bibliothèques --
import type {
  Announcements,
  DragCancelEvent,
  DragEndEvent,
  DragMoveEvent,
  DragStartEvent,
  SensorDescriptor,
  SensorOptions,
} from '@dnd-kit/core'

// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'
import type { PlanVariables, RankVariables } from '@/hooks/planning/types'
import type { RowSelection } from '@/hooks/types'
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { PlanningIssue } from '@/types/planning/planning.types'
import type { Sprint } from '@/types/planning/sprints.types'

/** Gestes de classement d'une ligne */
export type RowAction = 'up' | 'down' | 'top' | 'bottom'

/** Bouton de classement d'une ligne : son geste et son icône */
export type RowActionButton = {
  action: RowAction
  icon: IconName
}

/** Groupe que le menu « Déplacer vers » propose */
export type MoveTarget = {
  /** `backlog` ou l'identifiant du sprint */
  key: string
  label: string
}

/** État d'un glisser en cours, lu par les groupes mais jamais par une ligne */
export type BacklogDragState = {
  activeId: string | null
  /** Clé du groupe d'origine de la ligne tenue */
  fromGroup: string | null
  /** Clé du groupe survolé */
  overGroup: string | null
  overRow: string | null
  overSide: 'before' | 'after'
}

/** Droits de la personne sur la planification, lus sur le projet */
export type BacklogAccess = {
  /** Classer les tickets : `issue.edit.any` */
  canRank: boolean
  /** Mettre un ticket dans un sprint ou l'en sortir : `sprint.manage` */
  canPlan: boolean
}

/** Propriétés du contenu d'une ligne */
export type RowBodyProps = {
  issue: PlanningIssue
  projectId: string
  pending: boolean
}

/** Propriétés des boutons d'une ligne */
export type RowActionsProps = {
  issue: PlanningIssue
  first: boolean
  last: boolean
  /** Vrai quand le groupe a des tickets que la page n'a pas chargés : « En bas » reste possible */
  more: boolean
  canRank: boolean
  targets: readonly MoveTarget[]
  onRank: (issue: PlanningIssue, action: RowAction) => void
  onMoveTo: (issue: PlanningIssue, key: string) => void
}

/** Propriétés de la ligne déplaçable */
export type BacklogRowProps = Omit<RowActionsProps, 'canRank'> & {
  projectId: string
  canRank: boolean
  /** Vrai quand la ligne peut être prise */
  draggable: boolean
  pending: boolean
  /** Vrai quand le groupe de la ligne ne reçoit rien pendant le glisser */
  blocked: boolean
  /** Côté de la barre de dépôt montrée sur la ligne, pendant un glisser entre groupes */
  drop: 'before' | 'after' | null
  /** Vrai quand la ligne est cochée pour une action en lot */
  selected: boolean
  /** Coche ou décoche la ligne ; `range` vrai quand Maj est tenu */
  onSelect: (id: string, range: boolean) => void
}

/** Propriétés d'un groupe du backlog */
export type BacklogGroupViewProps = {
  group: BacklogGroup
  projectId: string
  access: BacklogAccess
  sprintsEnabled: boolean
  /** Groupes où une ligne peut aller, pour le menu « Déplacer vers » */
  targets: readonly MoveTarget[]
  pendingId: string | null
  drag: BacklogDragState
  /** Premier et dernier des sprints planifiés, pour monter ou descendre un sprint */
  plannedFirst: boolean
  plannedLast: boolean
  onRank: (issue: PlanningIssue, action: RowAction) => void
  onMoveTo: (issue: PlanningIssue, key: string) => void
  onMore: (key: string) => void
  onSprint: (action: SprintAction, sprint: Sprint) => void
  /** Sélection des lignes pour les actions en lot */
  selection: RowSelection
}

/** Actions que l'en-tête d'un sprint propose */
export type SprintAction = 'start' | 'complete' | 'edit' | 'delete' | 'up' | 'down'

/** Propriétés de l'en-tête d'un groupe */
export type GroupHeaderProps = {
  group: BacklogGroup
  canManage: boolean
  plannedFirst: boolean
  plannedLast: boolean
  onSprint: (action: SprintAction, sprint: Sprint) => void
}

/** Réglages du glisser-déposer du backlog */
export type UseBacklogDndOptions = {
  groups: readonly BacklogGroup[]
  access: BacklogAccess
  onRank: (variables: RankVariables) => void
  onPlan: (variables: PlanVariables) => void
}

/** Ce que le glisser-déposer rend à l'onglet du backlog */
export type UseBacklogDnd = {
  sensors: SensorDescriptor<SensorOptions>[]
  drag: BacklogDragState
  held: PlanningIssue | null
  announcements: Announcements
  instructions: string
  handlers: {
    onDragStart: (event: DragStartEvent) => void
    onDragMove: (event: DragMoveEvent) => void
    onDragEnd: (event: DragEndEvent) => void
    onDragCancel: (event: DragCancelEvent) => void
  }
}

/** Propriétés de la section « Sprints » */
export type SprintsBarProps = {
  enabled: boolean
  canManage: boolean
  closed: readonly Sprint[]
  onCreate: () => void
  onToggle: (enable: boolean) => void
  onReport: (sprint: Sprint) => void
}
