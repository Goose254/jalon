// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { activeOptions } from '@/pages/projects/tickets/shared/custom.utils'
import type { CustomFieldInputProps } from '@/pages/projects/tickets/shared/shared.types'
import type { FieldOption } from '@/types/issues/definitions.types'

/** Contrôle d'un champ personnalisé selon son genre : texte, texte long, nombre, date, choix ou choix multiple. */
export const CustomFieldInput = ({
  field,
  value,
  error,
  onChange,
  hideLabel = false,
  autoFocus = false,
}: CustomFieldInputProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const label: string = field.required ? `${field.name} ${t('fields.requiredMark')}` : field.name
  const common = {
    label: hideLabel ? undefined : label,
    'aria-label': hideLabel ? field.name : undefined,
    required: field.required,
    error,
    autoFocus,
  }
  const text: string = typeof value === 'string' ? value : ''

  switch (field.kind) {
    case 'long_text':
      return (
        <TextAreaField
          {...common}
          value={text}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )
    case 'number':
      return (
        <TextField
          {...common}
          type="number"
          step="any"
          value={text}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )
    case 'date':
      return (
        <TextField
          {...common}
          type="date"
          value={text}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )
    case 'select':
      return (
        <SelectField
          {...common}
          options={[
            { value: '', label: t('fields.noChoice') },
            ...activeOptions(field).map((option: FieldOption): SelectOption => ({
              value: option.id,
              label: option.label,
            })),
          ]}
          value={text}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )
    case 'multi_select': {
      const picked: string[] = Array.isArray(value) ? value : []

      return (
        <Box
          component="fieldset"
          className={classes['fieldset']}
          aria-invalid={error === undefined ? undefined : true}
        >
          <legend className={classes['legend']}>{hideLabel ? field.name : label}</legend>
          {activeOptions(field).map((option: FieldOption): ReactElement => (
            <CheckField
              key={option.id}
              label={option.label}
              checked={picked.includes(option.id)}
              onChange={(checked: boolean): void =>
                onChange(
                  checked
                    ? [...picked, option.id]
                    : picked.filter((id: string): boolean => id !== option.id),
                )
              }
            />
          ))}
          {error !== undefined && <p className={classes['fieldError']}>{error}</p>}
        </Box>
      )
    }
    default:
      return (
        <TextField
          {...common}
          value={text}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            onChange(event.currentTarget.value)
          }
        />
      )
  }
}
