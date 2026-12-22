// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { RECURRENCE_NAME_MAX, type RecurrenceSchedule } from '@jalon/shared'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRecurrenceMutations } from '@/hooks/recurrences/useRecurrenceMutations'
import { ScheduleFields } from '@/pages/projects/settings/recurrences/ScheduleFields'
import { SchedulePreview } from '@/pages/projects/settings/recurrences/SchedulePreview'
import { TemplateCopy } from '@/pages/projects/settings/recurrences/TemplateCopy'
import { TicketFields } from '@/pages/projects/settings/recurrences/TicketFields'
import { blankDraft, draftOf } from '@/pages/projects/settings/recurrences/recurrences.draft'
import type {
  RecurrenceDialogProps,
  RecurrenceDraft,
  RecurrenceErrors,
  ScheduleDraft,
} from '@/pages/projects/settings/recurrences/recurrences.types'
import {
  changeOf,
  errorsOf,
  inputOf,
  scheduleOf,
} from '@/pages/projects/settings/recurrences/recurrences.utils'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'

/** Ajout, modification ou copie d'une récurrence : le ticket à créer, le calendrier, et les dates qui en découlent à mesure. */
export const RecurrenceDialog = ({
  projectId,
  target,
  types,
  defaults,
  opened,
  onClose,
}: RecurrenceDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { create, update } = useRecurrenceMutations(projectId)
  const start = (): RecurrenceDraft => {
    if (target === null) {
      return blankDraft(types[0]?.id ?? '', defaults.timeZone)
    }
    const { kind, recurrence } = target

    return draftOf(
      recurrence,
      kind === 'duplicate'
        ? `${recurrence.name}${t('recurrences.copySuffix')}`.slice(0, RECURRENCE_NAME_MAX)
        : recurrence.name,
    )
  }
  const [draft, setDraft] = useState<RecurrenceDraft>(start)
  const [errors, setErrors] = useState<RecurrenceErrors>({})
  const [shown, setShown] = useState<boolean>(opened)
  // L'éditeur garde son contenu : une clé neuve le recrée à l'ouverture et à la recopie d'un modèle.
  const [contentKey, setContentKey] = useState<number>(0)
  // Chaque ouverture repart de la cible telle que la liste la sert à ce moment.
  if (opened !== shown) {
    setShown(opened)
    if (opened) {
      setDraft(start())
      setErrors({})
      setContentKey(contentKey + 1)
    }
  }
  const editing: boolean = target?.kind === 'edit'
  const mutation = editing ? update : create
  const schedule: RecurrenceSchedule | null = scheduleOf(draft.schedule)
  const patch = (change: Partial<RecurrenceDraft>): void =>
    setDraft((current: RecurrenceDraft): RecurrenceDraft => ({ ...current, ...change }))

  const close = (): void => {
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    if (mutation.isPending) {
      return
    }
    const found: RecurrenceErrors = errorsOf(t, draft)
    setErrors(found)
    if (Object.keys(found).length > 0 || schedule === null) {
      return
    }
    const input = inputOf(draft, schedule)
    if (target?.kind !== 'edit') {
      create.mutate(input, { onSuccess: close })

      return
    }
    const change = changeOf(input, target.recurrence)
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: target.recurrence.id, change }, { onSuccess: close })
  }

  return (
    <ConfirmDialog
      opened={opened}
      wide
      title={
        editing
          ? t('recurrences.dialog.editTitle')
          : target?.kind === 'duplicate'
            ? t('recurrences.dialog.duplicateTitle')
            : t('recurrences.dialog.addTitle')
      }
      confirmLabel={editing ? t('common.save') : t('common.add')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('recurrences.dialog.name')}
          hint={t('recurrences.dialog.nameHint')}
          autoComplete="off"
          maxLength={RECURRENCE_NAME_MAX}
          data-autofocus
          value={draft.name}
          error={errors.name}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            patch({ name: event.currentTarget.value })
          }
        />
        <TemplateCopy
          projectId={projectId}
          onCopy={(change: Partial<RecurrenceDraft>): void => {
            patch(change)
            setContentKey(contentKey + 1)
          }}
        />
        <TicketFields
          key={contentKey}
          projectId={projectId}
          types={types}
          draft={draft}
          errors={errors}
          onChange={patch}
        />
        <ScheduleFields
          schedule={draft.schedule}
          errors={errors}
          onChange={(change: Partial<ScheduleDraft>): void =>
            patch({ schedule: { ...draft.schedule, ...change } })
          }
        />
        <SchedulePreview
          schedule={schedule}
          done={editing ? (target?.recurrence.occurrences ?? 0) : 0}
          title={draft.title}
          language={defaults.language}
        />
        {mutation.isError && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
