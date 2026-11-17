// -- Imports internes --
import type { PlanningIssue } from '@/types/planning/planning.types'
import type { Sprint } from '@/types/planning/sprints.types'

/** Groupe du backlog : un sprint, ou les tickets hors des sprints ouverts */
export type BacklogGroup = {
  /** Identifiant du sprint ; nul pour le backlog */
  id: string | null
  kind: 'sprint' | 'backlog'
  sprint: Sprint | null
  /** Tickets non terminés du groupe dans l'ordre du rang, ceux déjà chargés */
  issues: PlanningIssue[]
  /** Tickets non terminés du groupe, au-delà de ceux chargés compris */
  total: number
  points: number
  /** Position pour lire la suite ; nulle quand le groupe est lu en entier */
  nextCursor: string | null
}

/** Backlog du projet */
export type Backlog = {
  sprintsEnabled: boolean
  groups: BacklogGroup[]
}

/** Pages supplémentaires déjà demandées par groupe, par clé de groupe (`backlog` ou l'identifiant du sprint) */
export type BacklogDepth = Record<string, number>
