// -- Imports internes --
import type {
  TYPE_COLOR_KEYS,
  TYPE_ICON_KEYS,
} from '@/pages/projects/settings/workflow/workflow.constants'
import type { GrantableRole } from '@/types/projects/projects.types'
import type { IssueStatus, IssueType, Transition, Workflow } from '@/types/workflow/workflow.types'

/** Propriétés d'une section du workflow : l'identifiant du projet et les définitions lues */
export type WorkflowSectionProps = {
  projectId: string
  workflow: Workflow
}

/** Propriétés d'une section qui propose aussi les rôles du projet */
export type TransitionsSectionProps = WorkflowSectionProps & {
  /** Rôles du projet ; nul tant qu'ils chargent ou quand ils sont illisibles */
  roles: readonly GrantableRole[] | null
  /** Détermine si la lecture des rôles a été refusée ou a échoué */
  rolesFailed: boolean
}

/** Propriétés du tableau des statuts */
export type StatusesTableProps = {
  statuses: readonly IssueStatus[]
  onMove: (status: IssueStatus, delta: -1 | 1) => void
  onEdit: (status: IssueStatus) => void
  onDelete: (status: IssueStatus) => void
}

/** Propriétés de la boîte d'ajout et de modification d'un statut */
export type StatusDialogProps = {
  projectId: string
  /** Statut modifié ; nul pour un ajout */
  status: IssueStatus | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de suppression d'un statut */
export type DeleteStatusDialogProps = {
  projectId: string
  /** Statut à supprimer, tel que le serveur le décrit en dernier */
  status: IssueStatus | null
  /** Autres statuts du projet, qui peuvent recevoir ses tickets */
  others: readonly IssueStatus[]
  opened: boolean
  onClose: () => void
}

/** Propriétés du tableau des transitions */
export type TransitionsTableProps = {
  transitions: readonly Transition[]
  statuses: readonly IssueStatus[]
  roles: readonly GrantableRole[] | null
  onEdit: (transition: Transition) => void
  onDelete: (transition: Transition) => void
}

/** Propriétés de la boîte d'ajout et de modification d'une transition */
export type TransitionDialogProps = {
  projectId: string
  /** Transition modifiée ; nulle pour un ajout */
  transition: Transition | null
  statuses: readonly IssueStatus[]
  roles: readonly GrantableRole[] | null
  rolesFailed: boolean
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de suppression d'une transition */
export type DeleteTransitionDialogProps = {
  projectId: string
  transition: Transition | null
  /** Texte du passage, déjà en toutes lettres */
  label: string
  opened: boolean
  onClose: () => void
}

/** Avertissement sur les règles de passage */
export type TransitionWarning =
  | { kind: 'unreachable'; status: IssueStatus }
  | { kind: 'pointless'; transition: Transition; status: IssueStatus }

/** Propriétés des avertissements sur les règles de passage */
export type TransitionWarningsProps = {
  warnings: readonly TransitionWarning[]
}

/** Propriétés du tableau des types */
export type TypesTableProps = {
  types: readonly IssueType[]
  onEdit: (type: IssueType) => void
  onDelete: (type: IssueType) => void
}

/** Propriétés de la boîte d'ajout et de modification d'un type */
export type TypeDialogProps = {
  projectId: string
  /** Type modifié ; nul pour un ajout */
  type: IssueType | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de suppression d'un type */
export type DeleteTypeDialogProps = {
  projectId: string
  type: IssueType | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la pastille d'un type : icône sur la couleur du type */
export type TypeChipProps = {
  icon: string
  color: string
}

/** Clé du nom d'une icône ou d'une couleur de type */
export type LabelKey =
  | (typeof TYPE_ICON_KEYS)[keyof typeof TYPE_ICON_KEYS]
  | (typeof TYPE_COLOR_KEYS)[keyof typeof TYPE_COLOR_KEYS]
