// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type {
  DueDateEditorProps,
  TicketSectionProps,
} from '@/pages/projects/tickets/view/view.types'
import { formatLongDate } from '@/utils/date.utils'

const DueDateEditor = ({ value, saving, onSave, close }: DueDateEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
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
        aria-label={t('fields.dueDate')}
        value={draft}
        autoFocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setDraft(event.currentTarget.value)
        }
      />
    </InlineForm>
  )
}

/** Échéance : une date, effaçable en vidant le champ. */
export const DueDateRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context

  return (
    <FieldRow
      label={t('fields.dueDate')}
      editLabel={t('view.editField', { field: t('fields.dueDate') })}
      editable={access.edit}
      display={
        issue.dueDate === null ? (
          <span className={classes['muted']}>{t('fields.noDueDate')}</span>
        ) : (
          formatLongDate(`${issue.dueDate}T12:00:00`)
        )
      }
      renderEditor={(close: () => void): ReactElement => (
        <DueDateEditor
          value={issue.dueDate ?? ''}
          saving={editing.saving}
          onSave={(value: string): Promise<boolean> =>
            editing.patch({ dueDate: value === '' ? null : value })
          }
          close={close}
        />
      )}
    />
  )
}
