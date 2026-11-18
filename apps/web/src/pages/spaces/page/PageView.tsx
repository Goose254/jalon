// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { PageLoader } from '@/components/ui/molecules/feedback/PageLoader'
import { usePageQuery } from '@/hooks/spaces/usePageQueries'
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
