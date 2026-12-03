// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { IssueView } from '../../issues/issue.types.js'
import type { SprintView } from '../sprints/sprint.types.js'

export type BoardColumn = {
  status: {
    id: string
    name: string
    category: IssueStatusCategory
    position: number
    /** Nombre maximal de tickets en cours dans la colonne ; `null` sans limite. */
    wipLimit: number | null
  }
  /** Les tickets de la colonne dans l'ordre du rang, `BOARD_COLUMN_CAP` au plus. */
  issues: IssueView[]
  /** Tickets de la colonne qui satisfont les filtres, au-delà de la limite compris. */
  total: number
  points: number
  /** Tickets que la colonne compte pour sa limite d'en-cours : tous ceux du tableau, hors filtres. */
  wipCount: number
  /** Tickets de la colonne qui ne sont pas servis. */
  beyond: number
  /** Tickets terminés plus anciens que la fenêtre, repliés hors de la colonne ; 0 hors d'une colonne terminée. */
  older: number
}

export type BoardView = {
  sprintsEnabled: boolean
  /** Vrai quand une colonne pleine refuse l'entrée d'une carte. */
  wipLimitsBlocking: boolean
  /** Jours pendant lesquels une colonne terminée montre ce qui vient d'y entrer. */
  doneWindowDays: number
  /** Date (UTC) avant laquelle un ticket terminé est replié : le filtre `doneBefore` de la liste la reprend. */
  doneBefore: string
  /** Le sprint actif dont le tableau montre les tickets ; `null` sans sprints ou sans sprint actif. */
  sprint: SprintView | null
  columns: BoardColumn[]
}
