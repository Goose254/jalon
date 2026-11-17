// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useParams } from 'react-router'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { useIssueQuery } from '@/hooks/issues/useIssueQueries'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { TicketNotFound } from '@/pages/projects/tickets/shared/TicketNotFound'
import { TicketView } from '@/pages/projects/tickets/view/TicketView'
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
    return <PageLoader />
  }

  return (
    <TicketView
      project={project}
      issue={query.data}
    />
  )
}
