// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, useOutletContext, useParams } from 'react-router'

// -- Imports internes --
import { SpaceWorkspace } from '@/pages/spaces/SpaceWorkspace'
import type { SpaceContext } from '@/pages/spaces/shared/spaces.shared.types'
import { projectDocumentsPath, spacePagePath, spacePath } from '@/router/constants'

/**
 * Racine d'un espace et page d'un espace. La base de connaissances d'un projet s'affiche dans le cadre du projet :
 * son adresse d'espace y redirige, et les deux adresses restent valables.
 */
export const SpaceRoute = (): ReactElement => {
  const { space } = useOutletContext<SpaceContext>()
  const { pageId = null } = useParams()

  if (space.projectId !== null) {
    return (
      <Navigate
        to={projectDocumentsPath(space.projectId, pageId ?? undefined)}
        replace
      />
    )
  }

  return (
    <SpaceWorkspace
      space={space}
      pageId={pageId}
      rootPath={spacePath(space.key)}
      pagePath={(id: string): string => spacePagePath(space.key, id)}
      settingsPath={spacePath(space.key) + '/parametres'}
    />
  )
}
