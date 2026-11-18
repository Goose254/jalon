// -- Imports internes --
import type { DeadEvent } from '@/types/gitlab/gitlab.types'

/** Propriétés du tableau des événements abandonnés */
export type DeadEventsTableProps = {
  events: readonly DeadEvent[]
  /** Appelé pour remettre un événement dans la file */
  onReplay: (event: DeadEvent) => void
  /** Identifiant de l'événement en cours de rejeu ; nul sinon */
  replaying: string | null
}
