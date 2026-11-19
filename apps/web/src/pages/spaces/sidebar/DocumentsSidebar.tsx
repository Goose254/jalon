// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { useSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import { frameOf } from '@/pages/spaces/sidebar/spaceFrame.utils'
import { PageTreePane } from '@/pages/spaces/tree/PageTreePane'
import type { DocumentsRoute } from '@/router/documentsRoute'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Section de la navigation pour les documents : l'espace de l'adresse (ou la base de connaissances du projet) et son arbre. */
export const DocumentsSidebar = ({ route }: { route: DocumentsRoute }): ReactElement | null => {
  const { t } = useTranslation('spaces')
  const spaces = useSpacesQuery('all')
  const space: SpaceView | undefined = spaces.data?.find((candidate: SpaceView): boolean =>
    route.kind === 'space'
      ? candidate.key === route.spaceKey
      : candidate.projectId === route.projectId,
  )
  const page = usePageQuery(route.pageId ?? '')

  if (space === undefined) {
    return (
      <p
        role="status"
        aria-live="polite"
      >
        {spaces.isPending ? t('tree.loading') : ''}
      </p>
    )
  }
  const frame = frameOf(space)

  return (
    <PageTreePane
      space={space}
      currentId={route.pageId}
      currentAncestors={(page.data?.ancestors ?? []).map(
        (ancestor: { id: string }): string => ancestor.id,
      )}
      pagePath={frame.pagePath}
      rootPath={frame.rootPath}
      settingsPath={frame.settingsPath}
    />
  )
}
