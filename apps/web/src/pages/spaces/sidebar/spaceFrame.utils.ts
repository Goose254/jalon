// -- Imports internes --
import type { SpaceFrame } from '@/pages/spaces/sidebar/sidebar.types'
import { projectDocumentsPath, spacePagePath, spacePath } from '@/router/constants'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Adresses d'un espace dans son cadre : la base de connaissances s'affiche dans le projet, l'espace autonome seul. */
export const frameOf = (space: SpaceView): SpaceFrame =>
  space.projectId !== null
    ? {
        rootPath: projectDocumentsPath(space.projectId),
        pagePath: (pageId: string): string =>
          projectDocumentsPath(space.projectId as string, pageId),
        settingsPath: null,
      }
    : {
        rootPath: spacePath(space.key),
        pagePath: (pageId: string): string => spacePagePath(space.key, pageId),
        settingsPath: `${spacePath(space.key)}/parametres`,
      }
