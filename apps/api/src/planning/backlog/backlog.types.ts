// -- Imports internes --
import type { IssueView } from '../../issues/issue.types.js'
import type { SprintView } from '../sprints/sprint.types.js'

export type BacklogGroup = {
  /** L'identifiant du sprint ; `null` pour le backlog (les tickets hors des sprints ouverts). */
  id: string | null
  kind: 'sprint' | 'backlog'
  sprint: SprintView | null
  /** Les tickets non terminés du groupe dans l'ordre du rang, une page au plus. */
  issues: IssueView[]
  /** Tickets non terminés du groupe, au-delà de la page compris. */
  total: number
  /** Leurs points, sommés par la base. */
  points: number
  /** Position pour lire la suite (`?group=&cursor=`) ; `null` quand le groupe est lu en entier. */
  nextCursor: string | null
}

export type BacklogView = { sprintsEnabled: boolean; groups: BacklogGroup[] }
