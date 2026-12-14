// -- Imports internes --
import type { CustomInput } from '@/pages/projects/tickets/shared/shared.types'
import type { FieldDefinition, FieldOption } from '@/types/issues/definitions.types'
import type { ChoiceValue, CustomValue } from '@/types/issues/issues.types'
import { formatLongDate } from '@/utils/date.utils'
import { byLocale } from '@/utils/locale.utils'

const numberFormat: () => Intl.NumberFormat = byLocale(
  (locale: string): Intl.NumberFormat => new Intl.NumberFormat(locale),
)

/** Champs qui s'appliquent à un type : ni archivés, ni limités à d'autres types ; dans l'ordre du projet. */
export const applicableFields = (
  fields: readonly FieldDefinition[],
  typeId: string,
): FieldDefinition[] =>
  fields
    .filter(
      (field: FieldDefinition): boolean =>
        !field.archived && (field.typeIds.length === 0 || field.typeIds.includes(typeId)),
    )
    .sort((a: FieldDefinition, b: FieldDefinition): number => a.position - b.position)

/** Options proposées pour un champ à choix : les options archivées n'y figurent plus. */
export const activeOptions = (field: FieldDefinition): FieldOption[] =>
  field.options
    .filter((option: FieldOption): boolean => !option.archived)
    .sort((a: FieldOption, b: FieldOption): number => a.position - b.position)

const isChoice = (value: unknown): value is ChoiceValue =>
  typeof value === 'object' && value !== null && 'id' in value && 'label' in value

/** Valeur de saisie d'un champ à partir de la valeur que le ticket sert ; vide quand il n'en a pas. */
export const inputFromValue = (
  field: FieldDefinition,
  value: CustomValue | undefined,
): CustomInput => {
  if (value === undefined) {
    return field.kind === 'multi_select' ? [] : ''
  }
  if (Array.isArray(value)) {
    return value.map((choice: ChoiceValue): string => choice.id)
  }
  if (isChoice(value)) {
    return value.id
  }

  return String(value)
}

/** Vrai quand la saisie ne dit rien. */
export const isBlank = (input: CustomInput | undefined): boolean =>
  input === undefined || (Array.isArray(input) ? input.length === 0 : input.trim() === '')

/** Valeur à envoyer pour une saisie ; `null` efface le champ. */
export const valueOfInput = (field: FieldDefinition, input: CustomInput): unknown => {
  if (isBlank(input)) {
    return null
  }
  if (field.kind === 'number') {
    return Number((input as string).replace(',', '.'))
  }
  if (field.kind === 'multi_select') {
    return input
  }

  return typeof input === 'string' ? input.trim() : input
}

/** Corps `custom` d'une création : les champs sans saisie sont omis. */
export const customBody = (
  fields: readonly FieldDefinition[],
  inputs: Readonly<Record<string, CustomInput>>,
): Record<string, unknown> => {
  const body: Record<string, unknown> = {}
  for (const field of fields) {
    const value: unknown = valueOfInput(field, inputs[field.key] ?? '')
    if (value !== null) {
      body[field.key] = value
    }
  }

  return body
}

/** Clés des champs obligatoires sans saisie. */
export const missingRequired = (
  fields: readonly FieldDefinition[],
  inputs: Readonly<Record<string, CustomInput>>,
): string[] =>
  fields
    .filter((field: FieldDefinition): boolean => field.required && isBlank(inputs[field.key]))
    .map((field: FieldDefinition): string => field.key)

/** Texte d'une valeur de champ servie par un ticket, ou une chaîne vide. */
export const displayValue = (field: FieldDefinition, value: CustomValue | undefined): string => {
  if (value === undefined) {
    return ''
  }
  if (Array.isArray(value)) {
    return value.map((choice: ChoiceValue): string => choice.label).join(', ')
  }
  if (isChoice(value)) {
    return value.label
  }
  if (field.kind === 'date') {
    return formatLongDate(`${String(value)}T12:00:00`)
  }

  return typeof value === 'number' ? numberFormat().format(value) : value
}
