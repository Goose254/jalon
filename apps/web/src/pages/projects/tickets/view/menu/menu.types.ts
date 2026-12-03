// -- Imports internes --
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { MovePlan } from '@/types/issues/actions.types'

/** Propriétés d'une fenêtre du menu d'un ticket (dupliquer, déplacer, convertir) */
export type TicketDialogProps = TicketSectionProps & {
  opened: boolean
  onClose: () => void
}

/** Choix de la personne dans la fenêtre de déplacement */
export type MoveFormState = {
  targetProjectId: string
  typeMap: Record<string, string>
  statusMap: Record<string, string>
  confirmDrops: boolean
}

/** Propriétés de la correspondance d'un déplacement */
export type MoveMappingProps = {
  plan: MovePlan
  form: MoveFormState
  onChange: (form: MoveFormState) => void
}

/** La fenêtre ouverte depuis le menu d'un ticket ; nulle quand le menu est fermé */
export type MenuDialog = 'clone' | 'move' | 'convert' | 'delete' | null
