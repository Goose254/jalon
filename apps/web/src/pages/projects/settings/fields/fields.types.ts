// -- Imports internes --
import type { CustomField, FieldOption } from '@/types/fields/fields.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Propriétés du tableau des champs, actifs ou archivés */
export type FieldsTableProps = {
  fields: readonly CustomField[]
  /** Types de ticket du projet, pour nommer ceux d'un champ ; nul tant qu'ils chargent */
  types: readonly IssueType[] | null
  /** Détermine si le tableau est celui des champs archivés */
  archived: boolean
  onMove: (field: CustomField, delta: -1 | 1) => void
  onEdit: (field: CustomField) => void
  onOptions: (field: CustomField) => void
  onArchive: (field: CustomField) => void
  onRestore: (field: CustomField) => void
  onDelete: (field: CustomField) => void
}

/** Propriétés de la boîte d'ajout et de modification d'un champ */
export type FieldDialogProps = {
  projectId: string
  /** Champ modifié ; nul pour un ajout */
  field: CustomField | null
  /** Types de ticket du projet ; nul tant qu'ils chargent ou quand ils sont illisibles */
  types: readonly IssueType[] | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de suppression d'un champ */
export type DeleteFieldDialogProps = {
  projectId: string
  field: CustomField | null
  opened: boolean
  onClose: () => void
}

/** Propriétés du panneau des options d'un champ à choix */
export type OptionsPanelProps = {
  projectId: string
  /** Champ tel que le serveur le décrit en dernier ; nul quand le panneau n'a jamais été ouvert */
  field: CustomField | null
  opened: boolean
  onClose: () => void
}

/** Propriétés d'une ligne d'option */
export type OptionRowProps = {
  option: FieldOption
  first: boolean
  last: boolean
  /** Clé du refus à afficher sur le champ de renommage de cette ligne */
  renameError: 'name_taken' | 'other' | null
  onMove: (delta: -1 | 1) => void
  onRename: (label: string, done: () => void) => void
  onArchive: () => void
  onRestore: () => void
  onDelete: () => void
}

/** Propriétés de la confirmation de suppression d'une option */
export type DeleteOptionDialogProps = {
  projectId: string
  fieldId: string
  option: FieldOption | null
  opened: boolean
  onClose: () => void
}
