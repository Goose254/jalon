/** Genres d'un champ personnalisé ; le genre ne change jamais après la création */
export type FieldKind = 'text' | 'long_text' | 'number' | 'date' | 'select' | 'multi_select'

/** Option d'un champ à choix */
export type FieldOption = {
  id: string
  label: string
  position: number
  archived: boolean
}

/** Définition d'un champ personnalisé avec ses options ; `typeIds` vide veut dire tous les types */
export type CustomField = {
  id: string
  /** Clé stable tirée du nom à la création */
  key: string
  name: string
  kind: FieldKind
  required: boolean
  position: number
  typeIds: string[]
  archived: boolean
  options: FieldOption[]
}

/** Corps de création d'un champ */
export type NewFieldInput = {
  name: string
  kind: FieldKind
  required: boolean
  typeIds: string[]
}

/** Corps de modification d'un champ : seuls les champs changés ; le genre n'en fait pas partie */
export type FieldChange = {
  name?: string
  required?: boolean
  typeIds?: string[]
}

/** Variables de la modification d'un champ */
export type UpdateFieldInput = {
  id: string
  change: FieldChange
}

/** Variables d'une action sur une option d'un champ */
export type OptionTarget = {
  fieldId: string
  optionId: string
}

/** Variables de l'ajout d'une option */
export type AddOptionInput = {
  fieldId: string
  label: string
}

/** Variables du renommage d'une option */
export type RenameOptionInput = OptionTarget & {
  label: string
}

/** Variables du nouvel ordre des options d'un champ */
export type OrderOptionsInput = {
  fieldId: string
  ids: string[]
}
