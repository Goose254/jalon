// -- Imports internes --
import type { SpaceAccess } from '@/pages/spaces/shared/spaces.shared.types'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Ce que la personne peut faire dans l'espace : ses permissions, rien dès que l'espace est archivé. */
export const accessOfSpace = (space: SpaceView): SpaceAccess => {
  const archived: boolean = space.archivedAt !== null

  return {
    archived,
    create: !archived && space.permissions.includes('page.create'),
    remove: !archived && space.permissions.includes('page.delete'),
    restrict: !archived && space.permissions.includes('page.restrict'),
  }
}
