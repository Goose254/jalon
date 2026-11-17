// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type { DateEditorProps, DateRowProps } from '@/pages/projects/tickets/view/view.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

const DateEditor = ({ label, value, saving, onSave, close }: DateEditorProps): ReactElement => {
  const [draft, setDraft] = useState<string>(value)

  return (
    <InlineForm
      pending={saving}
      onCancel={close}
      onSave={(): void => {
        if (draft === value) {
          close()

          return
        }
        void onSave(draft).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
    >
      <TextField
        type="date"
        aria-label={label}
        value={draft}
        autoFocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setDraft(event.currentTarget.value)
        }
      />
    </InlineForm>
  )
}

/** Une date de la colonne latérale (échéance, début) : un jour sans heure, effaçable en vidant le champ. */
export const DateRow = ({
  label,
  emptyText,
  value,
  editable,
  saving,
  onSave,
}: DateRowProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <FieldRow
      label={label}
      editLabel={t('view.editField', { field: label })}
      editable={editable}
      display={
        value === null ? (
          <span className={classes['muted']}>{emptyText}</span>
        ) : (
          formatCalendarDate(value)
        )
      }
      renderEditor={(close: () => void): ReactElement => (
        <DateEditor
          label={label}
          value={value ?? ''}
          saving={saving}
          onSave={(next: string): Promise<boolean> => onSave(next === '' ? null : next)}
          close={close}
        />
      )}
    />
  )
}
