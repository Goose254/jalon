// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { LabelsInput } from '@/pages/projects/tickets/shared/LabelsInput'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type {
  LabelsEditorProps,
  TicketSectionProps,
} from '@/pages/projects/tickets/view/view.types'

const LabelsEditor = ({ labels, saving, onSave, close }: LabelsEditorProps): ReactElement => {
  const [draft, setDraft] = useState<string[]>([...labels])

  return (
    <InlineForm
      pending={saving}
      onCancel={close}
      onSave={(): void => {
        void onSave(draft).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
    >
      <LabelsInput
        labels={draft}
        onChange={setDraft}
        autoFocus
      />
    </InlineForm>
  )
}

/** Étiquettes : des pastilles, éditées comme une liste. */
export const LabelsRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context

  return (
    <FieldRow
      label={t('fields.labels')}
      editLabel={t('view.editField', { field: t('fields.labels') })}
      editable={access.edit}
      display={
        issue.labels.length === 0 ? (
          <span className={classes['muted']}>{t('fields.noLabels')}</span>
        ) : (
          <ul
            className={classes['chips']}
            style={{ padding: 0, margin: 0, listStyle: 'none' }}
          >
            {issue.labels.map((label: string): ReactElement => (
              <li
                key={label}
                className={classes['chip']}
              >
                {label}
              </li>
            ))}
          </ul>
        )
      }
      renderEditor={(close: () => void): ReactElement => (
        <LabelsEditor
          labels={issue.labels}
          saving={editing.saving}
          onSave={(labels: string[]): Promise<boolean> => editing.patch({ labels })}
          close={close}
        />
      )}
    />
  )
}
