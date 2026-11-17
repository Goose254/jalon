// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DateRow } from '@/pages/projects/tickets/view/side/DateRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Date de début d'un epic : avec l'échéance, elle place l'epic sur la feuille de route. */
export const StartDateRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context

  return (
    <DateRow
      label={t('fields.startDate')}
      emptyText={t('fields.noStartDate')}
      value={issue.startDate}
      editable={access.edit}
      saving={editing.saving}
      onSave={(value: string | null): Promise<boolean> => editing.patch({ startDate: value })}
    />
  )
}
