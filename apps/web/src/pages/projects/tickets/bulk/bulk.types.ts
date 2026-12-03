// -- Imports internes --
import type { RowSelection } from '@/hooks/types'
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import type { BulkOutcome, BulkResult } from '@/types/issues/actions.types'
import type { IssueFilters } from '@/types/issues/issues.types'
import type { Project } from '@/types/projects/projects.types'

/** Les actions de la barre d'une sélection, dans l'ordre où elle les propose */
export type BulkKind =
  | 'status'
  | 'assignee'
  | 'labels'
  | 'priority'
  | 'sprint'
  | 'version'
  | 'epic'
  | 'watch'
  | 'unwatch'
  | 'archive'
  | 'restore'
  | 'delete'

/** Les tickets visés : leurs identifiants et les versions lues, que l'écriture refuse si elles ont changé */
export type BulkTarget = {
  ids: string[]
  versions: Record<string, number>
}

/** Ce que les actions en lot lisent de l'écran : les statuts du projet et les personnes que l'on peut désigner */
export type BulkScope = Pick<FilterScope, 'workflow' | 'people'>

/** Ce que la barre sait de la sélection, que la liste fournit */
export type BulkSelectionState = {
  selection: RowSelection
  /** Tickets affichés, dont ceux qui sont cochés */
  issues: readonly { id: string; version: number }[]
  filters: IssueFilters
  /** Vrai quand la liste a d'autres pages que celles affichées */
  hasMore: boolean
  /** Nombre de résultats du filtre, quand la liste le connaît : la barre l'annonce (« les N résultats ») */
  total?: number
}

/** Ce que le crochet de la cible rend à la barre */
export type BulkTargetState = {
  /** Cible de l'action : les tickets cochés, ou tous les résultats du filtre une fois rassemblés */
  target: BulkTarget | null
  /** Vrai quand tous les résultats du filtre sont visés */
  everything: boolean
  /** Vrai pendant que les résultats du filtre se rassemblent */
  gathering: boolean
  selectEverything: () => void
  /** Revient aux seuls tickets cochés */
  reset: () => void
}

/** Propriétés de la barre d'actions d'une sélection de tickets */
export type BulkBarProps = {
  project: Project
  scope: BulkScope
  state: BulkSelectionState
  /** Appelé quand une action a changé des tickets : la liste doit se recharger */
  onDone: () => void
}

/** Propriétés de la fenêtre d'une action en lot */
export type BulkDialogProps = {
  project: Project
  scope: BulkScope
  kind: BulkKind
  target: BulkTarget
  onClose: () => void
}

/** Saisies de la fenêtre d'une action en lot */
export type BulkForm = {
  value: string
  add: string
  remove: string
  confirmSubtasks: boolean
}

/** Propriétés du compte rendu d'une action en lot */
export type BulkSummaryProps = {
  result: BulkResult
  /** Vrai pour un aperçu : « peuvent être changés » plutôt que « faits » */
  preview: boolean
}

/** Propriétés des champs d'une action en lot */
export type BulkFieldsProps = {
  project: Project
  scope: BulkScope
  kind: BulkKind
  form: BulkForm
  onChange: (form: BulkForm) => void
}

/** Ticket ignoré ou en échec, avec le motif en clair */
export type BulkProblem = BulkOutcome
