// -- Imports internes --
import type { BacklogGroup } from '@/types/planning/backlog.types'
import type { Sprint } from '@/types/planning/sprints.types'

/** Fenêtre de sprint ouverte, avec le sprint qu'elle vise quand il y en a un */
export type SprintDialogState =
  | { kind: 'create' }
  | { kind: 'edit'; sprint: Sprint }
  | { kind: 'start'; sprint: Sprint }
  | { kind: 'complete'; sprint: Sprint }
  | { kind: 'delete'; sprint: Sprint }
  | { kind: 'toggle'; enable: boolean }

/** Boîte ouverte sur un sprint : le dernier état est gardé pendant la fermeture, pour rendre le focus */
export type SprintDialogsState = {
  current: SprintDialogState | null
  opened: boolean
  open: (state: SprintDialogState) => void
  close: () => void
}

/** Propriétés d'une fenêtre de sprint */
export type SprintDialogProps = {
  projectId: string
  opened: boolean
  onClose: () => void
}

/** Propriétés de la fenêtre de création ou de modification d'un sprint */
export type SprintFormDialogProps = SprintDialogProps & {
  /** Sprint à modifier ; nul pour une création */
  sprint: Sprint | null
}

/** Propriétés des fenêtres qui visent un sprint */
export type SprintTargetDialogProps = SprintDialogProps & {
  sprint: Sprint
}

/** Propriétés de la fenêtre de démarrage */
export type StartSprintDialogProps = SprintTargetDialogProps & {
  /** Sprint déjà actif, qui fera refuser le démarrage */
  active: Sprint | null
}

/** Propriétés de la fenêtre de clôture */
export type CompleteSprintDialogProps = SprintTargetDialogProps & {
  /** Sprints planifiés où les tickets non terminés peuvent aller */
  planned: readonly Sprint[]
}

/** Propriétés de la fenêtre qui active ou désactive les sprints */
export type ToggleSprintsDialogProps = SprintDialogProps & {
  enable: boolean
  /** Ce qui fera refuser la désactivation : un sprint actif, ou des tickets dans des sprints planifiés */
  blockers: { active: boolean; planned: number }
}

/** Propriétés de l'ensemble des fenêtres de sprint */
export type SprintDialogsProps = {
  projectId: string
  state: SprintDialogsState
  groups: readonly BacklogGroup[]
}

/** Propriétés du panneau du rapport d'un sprint */
export type SprintReportPanelProps = {
  projectId: string
  sprint: Sprint | null
  onClose: () => void
}

/** Propriétés de la liste des sprints clos */
export type ClosedSprintsProps = {
  sprints: readonly Sprint[]
  onReport: (sprint: Sprint) => void
}

/** Compte du rapport d'un sprint */
export type TallyName = 'committed' | 'completed' | 'carriedOver' | 'added' | 'removed'
