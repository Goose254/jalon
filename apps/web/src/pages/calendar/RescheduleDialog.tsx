// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { RescheduleDialogProps } from '@/pages/calendar/calendar.types'
import { isCalendarDate } from '@/utils/calendarDate.utils'

/**
 * « Changer l'échéance » au clavier ou au doigt : une date à choisir dans un champ, l'alternative au glisser-déposer.
 * La date de départ est l'échéance actuelle ; la boîte se remet à zéro à chaque ouverture.
 */
export const RescheduleDialog = ({
  issue,
  onCancel,
  onConfirm,
}: RescheduleDialogProps): ReactElement => {
  const { t } = useTranslation('planning')
  const [date, setDate] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const [shown, setShown] = useState<string | null>(null)

  // Une autre ouverture repart de l'échéance du ticket choisi.
  if ((issue?.id ?? null) !== shown) {
    setShown(issue?.id ?? null)
    setDate(issue?.dueDate ?? '')
    setMissing(false)
  }

  const submit = (): void => {
    if (!isCalendarDate(date)) {
      setMissing(true)

      return
    }
    onConfirm(date)
  }

  return (
    <ConfirmDialog
      opened={issue !== null}
      title={t('calendar.reschedule.title', { key: issue?.key ?? '' })}
      confirmLabel={t('calendar.reschedule.confirm')}
      onConfirm={submit}
      onCancel={onCancel}
    >
      <TextField
        type="date"
        label={t('calendar.reschedule.date')}
        hint={t('calendar.reschedule.hint')}
        error={missing ? t('calendar.reschedule.required') : undefined}
        value={date}
        data-autofocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
          setDate(event.currentTarget.value)
          setMissing(false)
        }}
      />
    </ConfirmDialog>
  )
}
