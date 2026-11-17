// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { useDebouncedText } from '@/hooks/useDebouncedText'
import type { CustomFilterInputProps } from '@/pages/projects/tickets/filters/filters.types'
import { activeOptions } from '@/pages/projects/tickets/shared/custom.utils'
import type { FieldOption } from '@/types/issues/definitions.types'

/**
 * Contrôle d'un champ personnalisé comme filtre, selon son genre : un choix pour les champs à choix, une date
 * ou un nombre exacts, une portion de texte pour les champs de texte. L'API filtre sur une seule valeur par
 * champ, même pour un choix multiple.
 */
export const CustomFilterInput = ({
  field,
  value,
  onChange,
}: CustomFilterInputProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [text, setText] = useDebouncedText(value, onChange)

  if (field.kind === 'select' || field.kind === 'multi_select') {
    const options: SelectOption[] = [
      { value: '', label: t('list.panel.anyValue') },
      ...activeOptions(field).map((option: FieldOption): SelectOption => ({
        value: option.id,
        label: option.label,
      })),
    ]

    return (
      <SelectField
        label={field.name}
        options={options}
        value={value}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          onChange(event.currentTarget.value)
        }
      />
    )
  }
  if (field.kind === 'date') {
    return (
      <TextField
        label={field.name}
        type="date"
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          onChange(event.currentTarget.value)
        }
      />
    )
  }

  return (
    <TextField
      label={field.name}
      type={field.kind === 'number' ? 'number' : 'text'}
      step={field.kind === 'number' ? 'any' : undefined}
      value={text}
      onChange={(event: ChangeEvent<HTMLInputElement>): void => setText(event.currentTarget.value)}
    />
  )
}
