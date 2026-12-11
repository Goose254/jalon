// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { TIME_NOTE_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/projects/tickets/view/time/Time.module.css'
import type {
  LogTimeDialogProps,
  TimeDraft,
  TimeDraftErrors,
} from '@/pages/projects/tickets/view/time/time.types'
import { draftOf, readDraft } from '@/pages/projects/tickets/view/time/time.utils'
import { timeErrorText } from '@/pages/projects/tickets/view/time/timeError.utils'

/**
 * Saisie de temps, ou modification d'une saisie : la durée écrite, le jour (aujourd'hui d'abord, jamais après) et
 * une note. Chaque ouverture (`round` change) repart d'un brouillon neuf ; la boîte reste montée pour rendre le focus
 * au bouton qui l'a ouverte. Échap annule, Entrée enregistre.
 */
export const LogTimeDialog = ({
  opened,
  round,
  onClose,
  mutations,
  today,
  entry,
}: LogTimeDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [draft, setDraft] = useState<TimeDraft>(draftOf(today, entry))
  const [errors, setErrors] = useState<TimeDraftErrors>({})
  const [seen, setSeen] = useState<number>(round)
  if (round !== seen) {
    setSeen(round)
    setDraft(draftOf(today, entry))
    setErrors({})
  }
  const mutation = entry === undefined ? mutations.create : mutations.update

  const patch = (change: Partial<TimeDraft>): void => {
    setDraft((current: TimeDraft): TimeDraft => ({ ...current, ...change }))
    setErrors({})
  }

  const submit = (): void => {
    const read = readDraft(t, draft, today)
    if ('errors' in read) {
      setErrors(read.errors)

      return
    }
    const done = { onSuccess: (): void => onClose() }
    if (entry === undefined) {
      mutations.create.mutate(read.input, done)
    } else {
      mutations.update.mutate({ id: entry.id, change: read.input }, done)
    }
  }

  return (
    <ConfirmDialog
      opened={opened}
      title={entry === undefined ? t('time.log') : t('time.editTitle')}
      confirmLabel={t('time.save')}
      loading={mutation.isPending}
      onCancel={onClose}
      onConfirm={submit}
    >
      <Box className={classes['fields']}>
        <TextField
          label={t('time.duration')}
          hint={t('time.durationHint')}
          autoComplete="off"
          data-autofocus
          value={draft.duration}
          error={errors.duration}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ duration: event.currentTarget.value })
          }
        />
        <TextField
          type="date"
          label={t('time.date')}
          max={today}
          value={draft.workedOn}
          error={errors.workedOn}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ workedOn: event.currentTarget.value })
          }
        />
        <TextAreaField
          label={t('time.note')}
          hint={t('time.noteHint')}
          maxLength={TIME_NOTE_MAX}
          value={draft.note}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
            patch({ note: event.currentTarget.value })
          }
        />
        {mutation.isError && (
          <InlineAlert tone="danger">{timeErrorText(t, mutation.error)}</InlineAlert>
        )}
      </Box>
    </ConfirmDialog>
  )
}
