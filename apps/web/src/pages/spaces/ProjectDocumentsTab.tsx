// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useParams } from 'react-router'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { useSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { SpaceWorkspace } from '@/pages/spaces/SpaceWorkspace'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { SpaceNotFound } from '@/pages/spaces/shared/SpaceNotFound'
import { projectDocumentsPath } from '@/router/constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Onglet « Documents » d'un projet : la base de connaissances du projet, avec la même vue d'espace dans le cadre du projet. */
export const ProjectDocumentsTab = (): ReactElement => {
  const { project } = useProjectContext()
  const { pageId = null } = useParams()
  const query = useSpacesQuery('all')

  if (query.isError) {
    return (
      <SpaceFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return <PageLoader />
  }
  const space: SpaceView | undefined = query.data.find(
    (candidate: SpaceView): boolean => candidate.projectId === project.id,
  )
  if (space === undefined) {
    return <SpaceNotFound />
  }

  return (
    <SpaceWorkspace
      space={space}
      pageId={pageId}
      inProject
      rootPath={projectDocumentsPath(project.id)}
      pagePath={(id: string): string => projectDocumentsPath(project.id, id)}
      settingsPath={null}
    />
  )
}
