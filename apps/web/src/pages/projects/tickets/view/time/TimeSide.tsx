// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { useTicketTimeQuery } from '@/hooks/time/useTicketTimeQuery'
import { useTimeMutations } from '@/hooks/time/useTimeMutations'
import { TimeRows } from '@/pages/projects/tickets/view/time/TimeRows'
import { timeAccess } from '@/pages/projects/tickets/view/time/time.utils'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Le temps dans la colonne latérale, pour un projet qui le suit ; rien tant qu'il n'est pas lu, ni s'il est refusé. */
export const TimeSide = ({ context }: TicketSectionProps): ReactElement | null => {
  const { project, issue, access } = context
  const query = useTicketTimeQuery(project.id, issue.number, true)
  const mutations = useTimeMutations(project.id, issue.number)

  if (query.data === undefined) {
    return null
  }

  return (
    <TimeRows
      time={query.data}
      mutations={mutations}
      access={timeAccess(project.permissions, access, issue.archivedAt !== null)}
    />
  )
}
