// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { CustomFieldInput } from '@/pages/projects/tickets/shared/CustomFieldInput'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import {
  displayValue,
  inputFromValue,
  isBlank,
  valueOfInput,
} from '@/pages/projects/tickets/shared/custom.utils'
import type { CustomInput } from '@/pages/projects/tickets/shared/shared.types'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type {
  CustomFieldEditorProps,
  CustomFieldRowProps,
} from '@/pages/projects/tickets/view/view.types'

const CustomFieldEditor = ({
  field,
  value,
  saving,
  onSave,
  close,
}: CustomFieldEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [draft, setDraft] = useState<CustomInput>(inputFromValue(field, value))
  const [missing, setMissing] = useState<boolean>(false)

  return (
    <InlineForm
      pending={saving}
      onCancel={close}
      onSave={(): void => {
        // Un champ obligatoire ne s'efface pas : le serveur le refuserait, on le dit avant.
        if (field.required && isBlank(draft)) {
          setMissing(true)

          return
        }
        void onSave(valueOfInput(field, draft)).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
    >
      <CustomFieldInput
        field={field}
        value={draft}
        hideLabel
        autoFocus
        error={missing ? t('fields.required') : undefined}
        onChange={(next: CustomInput): void => {
          setDraft(next)
          setMissing(false)
        }}
      />
    </InlineForm>
  )
}

/** Champ personnalisé : sa valeur selon le genre du champ, et son éditeur propre à ce genre. */
export const CustomFieldRow = ({ field, context }: CustomFieldRowProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context
  const value = issue.custom[field.key]
  const text: string = displayValue(field, value)
  const label: string = field.required ? `${field.name} ${t('fields.requiredMark')}` : field.name

  return (
    <FieldRow
      label={label}
      editLabel={t('view.editField', { field: field.name })}
      editable={access.edit}
      display={
        text === '' ? (
          <span className={classes['muted']}>{t('fields.notSet')}</span>
        ) : (
          <span className={field.kind === 'long_text' ? viewClasses['pre'] : undefined}>
            {text}
          </span>
        )
      }
      renderEditor={(close: () => void): ReactElement => (
        <CustomFieldEditor
          field={field}
          value={value}
          saving={editing.saving}
          onSave={(next: unknown): Promise<boolean> =>
            editing.patch({ custom: { [field.key]: next } })
          }
          close={close}
        />
      )}
    />
  )
}
