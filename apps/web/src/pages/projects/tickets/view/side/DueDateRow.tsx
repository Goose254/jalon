// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DateRow } from '@/pages/projects/tickets/view/side/DateRow'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Échéance : une date, effaçable en vidant le champ. */
export const DueDateRow = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context

  return (
    <DateRow
      label={t('fields.dueDate')}
      emptyText={t('fields.noDueDate')}
      value={issue.dueDate}
      editable={access.edit}
      saving={editing.saving}
      onSave={(value: string | null): Promise<boolean> => editing.patch({ dueDate: value })}
    />
  )
}
