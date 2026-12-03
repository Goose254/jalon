// -- Imports bibliothèques --
import { useEffect, type ReactElement } from 'react'
import { Navigate } from 'react-router'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useRecordView } from '@/hooks/overview/useRecordView'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
import { recordRecentPage } from '@/hooks/spaces/useRecentPages'
import { useSession } from '@/hooks/useSession'
import { FolderView } from '@/pages/spaces/page/FolderView'
import { PageGone } from '@/pages/spaces/page/PageGone'
import { PagePanel } from '@/pages/spaces/page/PagePanel'
import type { PageViewProps } from '@/pages/spaces/page/page.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { spacePagePath } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'

/** Statuts qui valent « page introuvable » : une page illisible est servie comme une page inconnue. */
const HIDDEN_STATUSES: readonly number[] = [400, 403, 404]

/** Page ouverte d'un espace : chargement, introuvable, échec, ou la page elle-même. Une page par connexion : la clé la renouvelle. */
export const PageView = ({ space, pageId, pagePath, rootPath }: PageViewProps): ReactElement => {
  const query = usePageQuery(pageId)
  const userId: string = useSession().data?.id ?? 'anonymous'
  const loaded: string | undefined = query.data?.id
  useRecordView(loaded === undefined ? null : { kind: 'page', id: loaded })

  // Une page lue entre dans les récentes (ses seuls identifiants sont gardés dans le navigateur).
  useEffect((): void => {
    if (loaded !== undefined) {
      recordRecentPage(userId, loaded)
    }
  }, [loaded, userId])

  if (query.isError && HIDDEN_STATUSES.includes(statusOf(query.error) ?? 0)) {
    // Une page lue qui répond maintenant « introuvable » a été archivée ou cachée pendant qu'elle était ouverte.
    return (
      <PageGone
        rootPath={rootPath}
        lost={query.data !== undefined}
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
    return <LoadingState variant="page" />
  }
  // Une page lue qui n'appartient plus à l'espace de l'adresse (déplacée vers un autre) s'ouvre dans son espace.
  if (query.data.spaceId !== space.id) {
    return (
      <Navigate
        replace
        to={spacePagePath(query.data.spaceKey, query.data.id)}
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
