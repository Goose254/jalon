// -- Imports internes --
import type { ActivityEvent, ActivityFilters } from '@/types/overview/activity.types'

/** Propriétés du flux d'activité : celui d'un projet, ou de tous les projets lus quand `projectId` est nul. */
export type ActivityFeedProps = {
  projectId: string | null
  /** Personnes proposées pour filtrer le flux ; vide, le filtre par personne n'existe pas */
  people?: readonly { id: string; displayName: string }[]
  /** Nombre d'événements montrés au plus ; sans limite, le flux se charge par pages */
  compact?: boolean
}

/** Propriétés d'une ligne du flux. */
export type ActivityRowProps = {
  event: ActivityEvent
  /** Montre la clé du projet : dans le flux de plusieurs projets */
  withProject: boolean
}

/** Propriétés des filtres du flux. */
export type ActivityFiltersProps = {
  filters: ActivityFilters
  people: readonly { id: string; displayName: string }[]
  onChange: (filters: ActivityFilters) => void
}
