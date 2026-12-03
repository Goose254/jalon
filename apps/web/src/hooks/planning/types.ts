// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { SubtasksRefusal } from '@/types/issues/actions.types'
import type { BoardFilters, BoardLaneMode } from '@/types/planning/board.types'
import type { PlanningIssue, RankPlacement } from '@/types/planning/planning.types'
import type { Sprint, SprintInput } from '@/types/planning/sprints.types'

/** Déplacement d'une carte du tableau : où elle va, dans la colonne d'un statut, et à quel index */
export type BoardMoveVariables = {
  issue: PlanningIssue
  statusId: string
  /** Index dans la colonne privée de la carte */
  index: number
  placement: RankPlacement
  /** Fait passer aussi les sous-tâches ouvertes au statut terminé */
  confirmSubtasks?: boolean
}

/** Un déplacement de carte refusé tant que des sous-tâches sont ouvertes, et le motif du refus */
export type SubtasksConfirm = {
  refusal: SubtasksRefusal
  variables: BoardMoveVariables
}

/** Classement d'un ticket dans son groupe du backlog */
export type RankVariables = {
  issue: PlanningIssue
  /** Groupe visé ; nul pour le backlog */
  groupId: string | null
  /** Index dans le groupe privé du ticket */
  index: number
  placement: RankPlacement
}

/** Ticket déposé dans un autre groupe : entrée ou sortie d'un sprint, puis classement quand il est permis */
export type PlanVariables = {
  issue: PlanningIssue
  /** Groupe quitté ; nul pour le backlog */
  fromGroupId: string | null
  /** Groupe visé ; nul pour le backlog */
  toGroupId: string | null
  index: number
  /** Place dans le groupe visé ; nulle quand la personne ne peut pas classer */
  placement: RankPlacement | null
}

/** Variables de la modification d'un sprint */
export type UpdateSprintVariables = {
  sprintId: string
  input: Partial<SprintInput>
}

/** Variables du démarrage d'un sprint */
export type StartSprintVariables = {
  sprintId: string
  startDate: string
  endDate: string
}

/** Variables de la clôture d'un sprint */
export type CompleteSprintVariables = {
  sprintId: string
  /** `backlog` ou l'identifiant d'un sprint planifié */
  moveTo: string
}

/** Ce que l'écran fait d'un refus, pour chaque geste : la copie d'avant est déjà remise */
export type MoveHandlers = {
  onBoardError?: (error: Error, variables: BoardMoveVariables) => void
  onRankError?: (error: Error, variables: RankVariables) => void
  onPlanError?: (error: Error, variables: PlanVariables) => void
}

/** Mutations de la planification d'un ticket sur le tableau et le backlog */
export type MoveMutations = {
  board: UseMutationResult<PlanningIssue, Error, BoardMoveVariables>
  rank: UseMutationResult<PlanningIssue, Error, RankVariables>
  plan: UseMutationResult<unknown, Error, PlanVariables>
}

/** Mutations sur les sprints d'un projet */
export type SprintMutations = {
  create: UseMutationResult<Sprint, Error, SprintInput>
  update: UseMutationResult<Sprint, Error, UpdateSprintVariables>
  remove: UseMutationResult<void, Error, string>
  reorder: UseMutationResult<Sprint[], Error, string[]>
  start: UseMutationResult<Sprint, Error, StartSprintVariables>
  complete: UseMutationResult<Sprint, Error, CompleteSprintVariables>
  setEnabled: UseMutationResult<void, Error, boolean>
}

/** Filtres du tableau et regroupement en lignes, portés par l'adresse */
export type BoardFiltersState = {
  filters: BoardFilters
  /** Texte des étiquettes tel que l'adresse le porte, séparées par des virgules : ce que le champ affiche */
  labelText: string
  lanes: BoardLaneMode
  /** Vrai quand l'adresse porte au moins un filtre */
  active: boolean
  /** Change un filtre ; une valeur vide le retire */
  set: (name: keyof BoardFilters, value: string) => void
  setLanes: (mode: BoardLaneMode) => void
  clear: () => void
}
