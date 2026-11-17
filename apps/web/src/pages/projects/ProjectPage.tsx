// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Outlet, useParams } from 'react-router'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { useProjectQuery } from '@/hooks/projects/useProjectQueries'
import { ProjectHeader } from '@/pages/projects/project/ProjectHeader'
import { ProjectNotFound } from '@/pages/projects/project/ProjectNotFound'
import { ProjectTabs } from '@/pages/projects/project/ProjectTabs'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { statusOf } from '@/services/api/error.utils'
import type { Project } from '@/types/projects/projects.types'

/** Statuts qui valent « projet introuvable » : un projet illisible est servi comme un projet inconnu. */
const HIDDEN_STATUSES: readonly number[] = [400, 403, 404]

/** Page d'un projet : en-tête, onglets par chemin et l'onglet courant. */
export const ProjectPage = (): ReactElement => {
  const { projectId = '' } = useParams()
  const query = useProjectQuery(projectId)
  const project: Project | undefined = query.data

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
    return <PageLoader />
  }

  return (
    <>
      <ProjectHeader project={project} />
      <ProjectTabs project={project}>
        <Outlet context={{ project }} />
      </ProjectTabs>
    </>
  )
}
