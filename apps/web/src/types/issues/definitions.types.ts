// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

/** Type de ticket défini par le projet */
export type IssueType = {
  id: string
  name: string
  icon: string
  color: string
  isEpic: boolean
  /** Un ticket de ce type est une sous-tâche */
  isSubtask: boolean
  position: number
  issueCount: number
}

/** Statut défini par le projet */
export type IssueStatus = {
  id: string
  name: string
  category: IssueStatusCategory
  position: number
  issueCount: number
}

/** Règle de passage d'un statut à un autre */
export type WorkflowTransition = {
  id: string
  name: string
  /** Statut de départ ; nul pour « depuis n'importe quel statut » */
  fromStatusId: string | null
  toStatusId: string
  roleIds: string[]
}

/** Types, statuts et transitions d'un projet */
export type Workflow = {
  types: IssueType[]
  statuses: IssueStatus[]
  transitions: WorkflowTransition[]
}

/** Genres de champ personnalisé */
export type FieldKind = 'text' | 'long_text' | 'number' | 'date' | 'select' | 'multi_select'

/** Option d'un champ à choix */
export type FieldOption = {
  id: string
  label: string
  position: number
  archived: boolean
}

/** Définition d'un champ personnalisé */
export type FieldDefinition = {
  id: string
  /** Clé stable : celle de `custom` dans les tickets */
  key: string
  name: string
  kind: FieldKind
  required: boolean
  position: number
  /** Types concernés ; vide pour tous */
  typeIds: string[]
  archived: boolean
  options: FieldOption[]
}
