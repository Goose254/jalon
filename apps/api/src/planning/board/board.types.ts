// -- Imports bibliothèques --
import type { IssueStatusCategory } from '@jalon/shared'

// -- Imports internes --
import type { IssueView } from '../../issues/issue.types.js'
import type { SprintView } from '../sprints/sprint.types.js'

export type BoardColumn = {
  status: { id: string; name: string; category: IssueStatusCategory; position: number }
  /** Les tickets de la colonne dans l'ordre du rang, `BOARD_COLUMN_CAP` au plus. */
  issues: IssueView[]
  /** Tickets de la colonne qui satisfont les filtres, au-delà de la limite compris. */
  total: number
  points: number
  /** Tickets de la colonne qui ne sont pas servis. */
  beyond: number
}

export type BoardView = {
  sprintsEnabled: boolean
  /** Le sprint actif dont le tableau montre les tickets ; `null` sans sprints ou sans sprint actif. */
  sprint: SprintView | null
  columns: BoardColumn[]
}
