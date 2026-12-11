// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@jalon/shared'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type { EstimateEditorProps } from '@/pages/projects/tickets/view/time/time.types'
import { readEstimate } from '@/pages/projects/tickets/view/time/time.utils'

/** Éditeur sur place de l'estimation : une durée écrite (`4h`, `1h30`, `90m`) ; vide la retire. */
export const EstimateEditor = ({
  value,
  saving,
  onSave,
  close,
}: EstimateEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [draft, setDraft] = useState<string>(value === null ? '' : formatDuration(value))
  const [error, setError] = useState<string | null>(null)

  return (
    <InlineForm
      pending={saving}
      onCancel={close}
      onSave={(): void => {
        const parsed = readEstimate(t, draft)
        if ('error' in parsed) {
          setError(parsed.error)

          return
        }
        if (parsed.minutes === value) {
          close()

          return
        }
        void onSave(parsed.minutes).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
    >
      <TextField
        autoComplete="off"
        aria-label={t('time.estimate')}
        hint={t('time.estimateHint')}
        value={draft}
        error={error ?? undefined}
        autoFocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
          setDraft(event.currentTarget.value)
          setError(null)
        }}
      />
    </InlineForm>
  )
}
