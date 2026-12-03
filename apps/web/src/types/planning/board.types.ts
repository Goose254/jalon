// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { PlanningIssue, RankPlacement } from '@/types/planning/planning.types'
import type { Sprint } from '@/types/planning/sprints.types'

/** Colonne du tableau : un statut et ses tickets dans l'ordre du rang */
export type BoardColumn = {
  status: {
    id: string
    name: string
    category: IssueStatusCategory
    position: number
    /** Nombre maximal de tickets en cours dans la colonne ; nul sans limite */
    wipLimit: number | null
  }
  issues: PlanningIssue[]
  /** Tickets de la colonne qui satisfont les filtres, au-delà de ceux servis compris */
  total: number
  points: number
  /** Tickets de la colonne que la réponse ne contient pas */
  beyond: number
  /** Tickets que la colonne compte pour sa limite d'en-cours : tous ceux du tableau, hors filtres */
  wipCount: number
  /** Tickets terminés plus anciens que la fenêtre, repliés hors de la colonne */
  older: number
}

/** Tableau du projet */
export type Board = {
  sprintsEnabled: boolean
  /** Vrai quand une colonne pleine refuse l'entrée d'une carte */
  wipLimitsBlocking: boolean
  /** Jours pendant lesquels une colonne terminée montre ce qui vient d'y entrer */
  doneWindowDays: number
  /** Date avant laquelle un ticket terminé est replié ; ouvre la liste filtrée sur les tickets repliés */
  doneBefore: string
  /** Sprint actif dont le tableau montre les tickets ; nul sans sprints ou sans sprint actif */
  sprint: Sprint | null
  columns: BoardColumn[]
}

/** Filtres du tableau, portés par l'adresse ; `me` désigne la personne connectée, `none` l'absence de valeur */
export type BoardFilters = {
  /** Identifiant de compte, `me` ou `none` */
  assignee?: string
  /** Identifiant d'epic ou `none` */
  epic?: string
  type?: string
  /** Étiquettes que le ticket doit toutes porter */
  label?: string[]
  q?: string
  /** Vrai : les sous-tâches sont des cartes ; sinon elles ne se voient que dans l'avancement de leur parent */
  subtasks?: boolean
}

/** Regroupement des cartes en lignes */
export type BoardLaneMode = 'none' | 'epic' | 'assignee'

/** Mouvement d'une carte : la colonne visée et la place dans cette colonne */
export type BoardMoveInput = {
  issueId: string
  version: number
  statusId: string
  /** Sans place, la carte va en bas de la colonne */
  placement?: RankPlacement
  /** Fait passer aussi les sous-tâches ouvertes au statut terminé */
  confirmSubtasks?: boolean
}
