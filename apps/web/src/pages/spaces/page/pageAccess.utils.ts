// -- Imports internes --
import type { PageAccess } from '@/pages/spaces/page/page.types'
import { accessOfSpace } from '@/pages/spaces/shared/spaceAccess.utils'
import type { PageView, SpaceView } from '@/types/spaces/spaces.types'

/** Ce que la personne peut faire sur la page : ses permissions sur elle, rien d'écrit dès que la page ou l'espace est archivé. */
export const accessOfPage = (space: SpaceView, page: PageView): PageAccess => {
  const base = accessOfSpace(space)
  const live: boolean = !base.archived && page.archivedAt === null
  const has = (key: PageView['permissions'][number]): boolean => page.permissions.includes(key)

  return {
    ...base,
    edit: live && has('page.edit'),
    comment: live && has('page.comment'),
    moderate: live && has('page.comment.moderate'),
    restrictPage: live && has('page.restrict'),
    removePage: live && has('page.delete'),
  }
}
