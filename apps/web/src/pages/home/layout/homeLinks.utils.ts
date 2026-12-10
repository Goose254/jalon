// -- Imports internes --
import { appliedQuery } from '@/pages/projects/tickets/filters/saved/savedFilters.utils'
import { viewParamsOf } from '@/pages/tickets/mine/mine.utils'
import { projectPath, ROUTES } from '@/router/constants'
import type { IssueFilters } from '@/types/issues/issues.types'
import type { HomeFilterBlock } from '@/types/overview/home.types'
import { writeFilters } from '@/utils/issueFilters.utils'

/** « Mes tickets » (tickets assignés, non terminés) dont l'échéance tombe au plus tard `until`, par échéance. */
export const dueListPath = (until: string): string => {
  const filters: IssueFilters = { dueBefore: until, sort: 'dueDate', order: 'asc' }

  return `${ROUTES.myTickets}?${writeFilters(new URLSearchParams(), filters).toString()}`
}

/** La liste complète d'un filtre enregistré : celle de son projet, ou « Mes tickets » pour un filtre sans projet. */
export const filterListPath = (block: HomeFilterBlock): string => {
  if (block.projectId !== null) {
    return `${projectPath(block.projectId)}?${writeFilters(new URLSearchParams(), block.query).toString()}`
  }
  const filters: IssueFilters = appliedQuery(block.query, null)
  const view: URLSearchParams = new URLSearchParams(
    Object.entries(viewParamsOf(filters)).flatMap(
      ([name, value]: [string, string | null]): [string, string][] =>
        value === null ? [] : [[name, value]],
    ),
  )

  return `${ROUTES.myTickets}?${writeFilters(view, filters).toString()}`
}
