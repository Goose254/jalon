// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusPillProps } from '@/pages/projects/tickets/shared/shared.types'
import { CATEGORY_TONE } from '@/pages/projects/tickets/shared/tickets.constants'

/** Statut d'un ticket : son nom dans une pastille dont le ton suit la catégorie. */
export const StatusPill = ({ status }: StatusPillProps): ReactElement => (
  <StatusBadge tone={CATEGORY_TONE[status.category]}>{status.name}</StatusBadge>
)
