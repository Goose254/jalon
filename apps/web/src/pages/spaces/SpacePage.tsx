// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Outlet, useParams } from 'react-router'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useSpaceByKey, type SpaceByKey } from '@/hooks/spaces/useSpaceQueries'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import { SpaceNotFound } from '@/pages/spaces/shared/SpaceNotFound'
import { statusOf } from '@/services/api/error.utils'

/**
 * Page d'un espace d'après sa clé : résout l'espace (la liste des espaces lisibles le retrouve) et le transmet aux
 * sous-routes. Un espace absent de la liste est servi comme un espace inconnu, qu'il n'existe pas ou qu'il soit illisible.
 */
export const SpacePage = (): ReactElement => {
  const { spaceKey = '' } = useParams()
  const lookup: SpaceByKey = useSpaceByKey(spaceKey)

  if (lookup.isError && [403, 404].includes(statusOf(lookup.error) ?? 0)) {
    return <SpaceNotFound />
  }
  if (lookup.isError) {
    return (
      <SpaceFailure
        error={lookup.error}
        onRetry={lookup.refetch}
      />
    )
  }
  if (lookup.isPending) {
    return <LoadingState variant="page" />
  }
  if (lookup.space === undefined) {
    return <SpaceNotFound />
  }

  return <Outlet context={{ space: lookup.space }} />
}
