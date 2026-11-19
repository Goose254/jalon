// -- Imports bibliothèques --
import { useEffect, type ReactElement } from 'react'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { recordRecentPage } from '@/hooks/spaces/useRecentPages'
import { useSession } from '@/hooks/useSession'
import { FolderView } from '@/pages/spaces/page/FolderView'
import { PageGone } from '@/pages/spaces/page/PageGone'
import { PagePanel } from '@/pages/spaces/page/PagePanel'
import type { PageViewProps } from '@/pages/spaces/page/page.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { statusOf } from '@/services/api/error.utils'

/** Statuts qui valent « page introuvable » : une page illisible est servie comme une page inconnue. */
const HIDDEN_STATUSES: readonly number[] = [400, 403, 404]

/** Page ouverte d'un espace : chargement, introuvable, échec, ou la page elle-même. Une page par connexion : la clé la renouvelle. */
export const PageView = ({ space, pageId, pagePath, rootPath }: PageViewProps): ReactElement => {
  const query = usePageQuery(pageId)
  const userId: string = useSession().data?.id ?? 'anonymous'
  const loaded: string | undefined = query.data?.id

  // Une page lue entre dans les récentes (ses seuls identifiants sont gardés dans le navigateur).
  useEffect((): void => {
    if (loaded !== undefined) {
      recordRecentPage(userId, loaded)
    }
  }, [loaded, userId])

  if (query.isError && HIDDEN_STATUSES.includes(statusOf(query.error) ?? 0)) {
    return (
      <PageGone
        rootPath={rootPath}
        lost={false}
      />
    )
  }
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
  // Une page qui n'appartient pas à l'espace de l'adresse est une page inconnue pour cet espace.
  if (query.data.spaceId !== space.id) {
    return (
      <PageGone
        rootPath={rootPath}
        lost={false}
      />
    )
  }

  if (query.data.kind === 'folder') {
    return (
      <FolderView
        key={query.data.id}
        space={space}
        page={query.data}
        pagePath={pagePath}
        rootPath={rootPath}
      />
    )
  }

  return (
    <PagePanel
      key={query.data.id}
      space={space}
      page={query.data}
      pagePath={pagePath}
      rootPath={rootPath}
    />
  )
}
