// -- Imports bibliothèques --
import type { QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import type { ResolvedPageRef } from '@/components/ui/organisms/types/pageEditor.types'
import { resolvePages } from '@/services/spaces/references.service'
import { PAGE_KEYS } from '@/services/spaces/spaceKeys'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/** Durée pendant laquelle une page citée résolue reste fraîche, en millisecondes. */
const RESOLVE_STALE_MS: number = 60_000

/**
 * Résout une page citée par la route de résolution, à travers le cache : une page illisible ou inconnue est
 * absente de la réponse et donne un résultat nul.
 */
export const resolvePageRef = async (
  client: QueryClient,
  pageId: string,
): Promise<ResolvedPageRef | null> => {
  const item: ReferenceItem | null = await client.query({
    queryKey: PAGE_KEYS.resolved(pageId),
    staleTime: RESOLVE_STALE_MS,
    queryFn: async (): Promise<ReferenceItem | null> =>
      (await resolvePages([pageId])).find((found: ReferenceItem): boolean => found.id === pageId) ??
      null,
  })

  return item !== null && item.kind === 'page'
    ? {
        id: item.id,
        title: item.title,
        spaceKey: item.spaceKey,
        pageKind: item.pageKind,
        icon: item.icon,
        iconColor: item.iconColor,
      }
    : null
}
