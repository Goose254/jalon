// -- Imports internes --
import type { CustomField, FieldKind } from '@/types/fields/fields.types'

/** Champs dans l'ordre d'affichage : par position. */
export const sortedFields = (fields: readonly CustomField[]): CustomField[] =>
  [...fields].sort((a: CustomField, b: CustomField): number => a.position - b.position)

/** Les deux genres qui portent des options. */
export const hasOptions = (kind: FieldKind): boolean => kind === 'select' || kind === 'multi_select'
