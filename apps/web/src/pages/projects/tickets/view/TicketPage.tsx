// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, useParams } from 'react-router'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useIssueQuery } from '@/hooks/issues/useIssueQueries'
import { useRecordView } from '@/hooks/overview/useRecordView'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketNotFound } from '@/pages/projects/tickets/shared/TicketNotFound'
import { TicketView } from '@/pages/projects/tickets/view/TicketView'
import { ticketPath } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'

/** Numéros acceptés : un entier positif ; toute autre forme désigne un ticket qui n'existe pas. */
const NUMBER_PATTERN: RegExp = /^[1-9][0-9]{0,8}$/

/** Statuts qui valent « ticket introuvable » : un ticket illisible est servi comme un ticket inconnu. */
const HIDDEN_STATUSES: readonly number[] = [400, 403, 404]

/** Page d'un ticket : charge le ticket et laisse la fiche à `TicketView`. */
export const TicketPage = (): ReactElement => {
  const { project } = useProjectContext()
  const { number = '' } = useParams()
  const valid: boolean = NUMBER_PATTERN.test(number)
  const query = useIssueQuery(project.id, valid ? Number(number) : 0)
  useRecordView(query.data === undefined ? null : { kind: 'issue', id: query.data.id })

  if (!valid || (query.isError && HIDDEN_STATUSES.includes(statusOf(query.error) ?? 0))) {
    return <TicketNotFound />
  }
  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return <LoadingState variant="page" />
  }

  // Un ticket déplacé : son ancienne adresse le sert encore, depuis son projet actuel ; l'écran suit.
  if (query.data.projectId !== project.id) {
    return (
      <Navigate
        to={ticketPath(query.data.projectId, query.data.number)}
        replace
      />
    )
  }

  return (
    <TicketView
      project={project}
      issue={query.data}
    />
  )
}
