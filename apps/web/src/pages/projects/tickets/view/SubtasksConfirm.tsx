// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { SubtasksRefusalDialog } from '@/pages/projects/tickets/shared/SubtasksRefusalDialog'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Confirmation, sur la fiche d'un ticket, d'un passage au statut terminé que ses sous-tâches ouvertes ont fait refuser. */
export const SubtasksConfirm = ({ context }: TicketSectionProps): ReactElement | null => {
  const { editing } = context
  const pending = editing.subtasksRefusal

  return pending === null ? null : (
    <SubtasksRefusalDialog
      refusal={pending.refusal}
      loading={editing.saving}
      onCancel={editing.dismissSubtasksRefusal}
      onConfirm={(): void => void editing.move(pending.transitionId, true)}
    />
  )
}
