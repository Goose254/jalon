// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Outlet, useMatch, useParams } from 'react-router'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useProjectQuery } from '@/hooks/projects/useProjectQueries'
import { ProjectHeader } from '@/pages/projects/project/ProjectHeader'
import { ProjectNotFound } from '@/pages/projects/project/ProjectNotFound'
import { ProjectTabs } from '@/pages/projects/project/ProjectTabs'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { ROUTES } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'
import type { Project } from '@/types/projects/projects.types'

/** Statuts qui valent « projet introuvable » : un projet illisible est servi comme un projet inconnu. */
const HIDDEN_STATUSES: readonly number[] = [400, 403, 404]

/** Page d'un projet : en-tête, onglets par chemin et l'onglet courant. */
export const ProjectPage = (): ReactElement => {
  const { projectId = '' } = useParams()
  const query = useProjectQuery(projectId)
  const project: Project | undefined = query.data
  // Un ticket s'ouvre sur toute la page : il porte son propre en-tête, sans celui du projet ni ses onglets.
  const onTicket: boolean = useMatch(ROUTES.projectTicket) !== null
  // Un document ouvert dans l'onglet « Documents » réduit l'en-tête pour laisser la hauteur à l'éditeur.
  const onDocument: boolean = useMatch(ROUTES.projectDocumentPage) !== null

  if (query.isError && HIDDEN_STATUSES.includes(statusOf(query.error) ?? 0)) {
    return <ProjectNotFound />
  }
  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (project === undefined) {
    return <LoadingState variant="page" />
  }

  if (onTicket) {
    return <Outlet context={{ project }} />
  }

  return (
    <>
      <ProjectHeader
        project={project}
        compact={onDocument}
      />
      <ProjectTabs
        project={project}
        compact={onDocument}
      >
        <Outlet context={{ project }} />
      </ProjectTabs>
    </>
  )
}
