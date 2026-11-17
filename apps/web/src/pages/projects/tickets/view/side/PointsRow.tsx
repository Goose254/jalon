// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { PointsInput } from '@/pages/projects/tickets/shared/planning.types'
import {
  formatPoints,
  parsePoints,
  pointsToInput,
} from '@/pages/projects/tickets/shared/points.utils'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type {
  PointsEditorProps,
  TicketSectionProps,
} from '@/pages/projects/tickets/view/view.types'

const PointsEditor = ({ value, saving, onSave, close }: PointsEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [draft, setDraft] = useState<string>(pointsToInput(value))
  const [invalid, setInvalid] = useState<boolean>(false)

  return (
    <InlineForm
      pending={saving}
      onCancel={close}
      onSave={(): void => {
        const parsed: PointsInput = parsePoints(draft)
        if (!parsed.valid) {
          setInvalid(true)

          return
        }
        if (parsed.value === value) {
          close()

          return
        }
        void onSave(parsed.value).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
    >
      <TextField
        inputMode="decimal"
        autoComplete="off"
        aria-label={t('fields.points')}
        hint={t('fields.pointsHint')}
        value={draft}
        error={invalid ? t('fields.pointsInvalid') : undefined}
        autoFocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
          setDraft(event.currentTarget.value)
          setInvalid(false)
        }}
      />
    </InlineForm>
  )
}

/** Points d'histoire : de 0 à 999, une décimale au plus ; vider le champ remet le ticket à « non estimé ». */
export const PointsRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context
  const label: string = t('fields.points')

  return (
    <FieldRow
      label={label}
      editLabel={t('view.editField', { field: label })}
      editable={access.edit}
      display={
        issue.points === null ? (
          <span className={classes['muted']}>{t('fields.noPoints')}</span>
        ) : (
          t('fields.pointsValue', { count: issue.points, value: formatPoints(issue.points) })
        )
      }
      renderEditor={(close: () => void): ReactElement => (
        <PointsEditor
          value={issue.points}
          saving={editing.saving}
          onSave={(value: number | null): Promise<boolean> => editing.patch({ points: value })}
          close={close}
        />
      )}
    />
  )
}
