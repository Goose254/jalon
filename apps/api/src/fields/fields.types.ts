// -- Imports internes --
import type { JsonValue } from '../audit/audit.types.js'

/** Les genres de champ ; le genre ne change jamais après la création. */
export const FIELD_KINDS = [
  'text',
  'long_text',
  'number',
  'date',
  'select',
  'multi_select',
] as const

export type FieldKind = (typeof FIELD_KINDS)[number]

export const FIELD_NAME_MAX = 60
export const OPTION_LABEL_MAX = 100
export const TEXT_MAX = 500
export const LONG_TEXT_MAX = 20_000
export const MULTI_SELECT_MAX = 50
/** Champs actifs par projet et options actives par champ. */
export const ACTIVE_FIELDS_MAX = 50
export const ACTIVE_OPTIONS_MAX = 100

export type FieldOptionView = {
  id: string
  label: string
  position: number
  archived: boolean
}

/** Définition d'un champ avec ses options ; `typeIds` vide veut dire tous les types de ticket. */
export type CustomFieldView = {
  id: string
  /** Clé stable tirée du nom à la création : celle de `custom` dans les tickets. */
  key: string
  name: string
  kind: FieldKind
  required: boolean
  position: number
  typeIds: string[]
  archived: boolean
  options: FieldOptionView[]
}

/** Valeur telle qu'elle est rangée dans le ticket : texte, nombre, date, identifiant d'option ou liste d'identifiants. */
export type StoredValue = string | number | string[]

export type StoredCustom = Record<string, StoredValue>

/** Une valeur servie : les choix portent leur libellé. */
export type ServedValue = JsonValue

/** Une ligne d'historique d'un champ : le nom du champ d'historique, la valeur avant et la valeur après. */
export type CustomChangeRow = { field: string; before: JsonValue; after: JsonValue }
