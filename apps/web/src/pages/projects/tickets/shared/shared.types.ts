// -- Imports bibliothèques --
import type { IssuePriority } from '@jalon/shared'

// -- Imports internes --
import type { SubtasksRefusal } from '@/types/issues/actions.types'
import type { FieldDefinition } from '@/types/issues/definitions.types'
import type { IssueStatusRef, IssueTypeRef, UserRef } from '@/types/issues/issues.types'

/** Propriétés de l'icône d'un type */
export type TypeIconProps = {
  type: IssueTypeRef
  /** Détermine si le nom du type s'affiche à côté de l'icône ; sinon l'icône porte le nom pour les lecteurs d'écran */
  showName?: boolean
}

/** Propriétés du repère de priorité */
export type PriorityMarkProps = {
  priority: IssuePriority
}

/** Propriétés de la pastille de points d'histoire */
export type PointsBadgeProps = {
  /** Points du ticket ; `null` quand il n'est pas estimé */
  points: number | null
}

/** Propriétés de la pastille de statut */
export type StatusPillProps = {
  status: IssueStatusRef
}

/** Propriétés de l'affichage d'une personne */
export type PersonLabelProps = {
  person: UserRef | null
  /** Texte quand il n'y a personne ; « non assigné » par défaut */
  emptyText?: string
}

/** Clés des textes de refus d'une action sur un ticket */
export type TicketErrorKey =
  | 'forbidden'
  | 'notFound'
  | 'stale'
  | 'transition_not_allowed'
  | 'invalid_parent'
  | 'epic_has_children'
  | 'required_field_missing'
  | 'attachment_limit'
  | 'link_exists'
  | 'version_archived'
  | 'sprint_closed'
  | 'epic_in_sprint'
  | 'sprints_disabled'
  | 'subtask_needs_parent'
  | 'subtask_has_children'
  | 'has_subtasks'
  | 'subtasks_not_done'
  | 'move_unmapped'
  | 'move_drops_values'
  | 'move_same_project'
  | 'move_subtask'
  | 'version_state'
  | 'bulk_too_large'
  | 'issue_archived'
  | 'not_done'
  | 'has_open_subtasks'
  | 'subtask_follows_parent'
  | 'not_archived'
  | 'tooLarge'
  | 'invalid'
  | 'generic'

/** Propriétés de la confirmation d'un passage au statut terminé que des sous-tâches ouvertes ont refusé */
export type SubtasksRefusalDialogProps = {
  refusal: SubtasksRefusal
  loading: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Propriétés du message d'un refus */
export type TicketErrorProps = {
  error: Error
}

/** Actions que la personne connectée peut tenter sur un ticket */
export type IssueAccess = {
  /** Modifier les champs, les liens et la description */
  edit: boolean
  /** Désigner le responsable */
  assign: boolean
  transition: boolean
  delete: boolean
  comment: boolean
  /** Supprimer les commentaires des autres */
  moderate: boolean
  attach: boolean
  /** Retirer la pièce jointe de n'importe qui */
  removeAnyAttachment: boolean
  /** Archiver ce ticket terminé */
  archive: boolean
  /** Restaurer ce ticket archivé */
  restore: boolean
}

/** Saisie d'un champ personnalisé : un texte, ou la liste des options cochées d'un choix multiple */
export type CustomInput = string | string[]

/** Propriétés du contrôle d'un champ personnalisé */
export type CustomFieldInputProps = {
  field: FieldDefinition
  value: CustomInput
  /** Message d'erreur du champ */
  error?: string
  onChange: (value: CustomInput) => void
  /** Détermine si l'étiquette visible est masquée (le nom reste porté par `aria-label`) */
  hideLabel?: boolean
  autoFocus?: boolean
}

/** Propriétés de la saisie des étiquettes */
export type LabelsInputProps = {
  labels: readonly string[]
  onChange: (labels: string[]) => void
  autoFocus?: boolean
}
