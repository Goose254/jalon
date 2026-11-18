// -- Imports bibliothèques --
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

// -- Imports internes --
import { usePageTreeQuery } from '@/hooks/spaces/usePageQueries'
import type { TreeData } from '@/pages/spaces/tree/tree.types'
import { groupByParent } from '@/pages/spaces/tree/tree.utils'
import { fetchPageChildren, fetchRootPages } from '@/services/spaces/pages.service'
import { SPACE_KEYS } from '@/services/spaces/spaceKeys'
import type { PageChild, PageNode } from '@/types/spaces/spaces.types'

/** Enfants d'un parent dans l'ordre */
export type Children = {
  entries: readonly PageChild[]
  isPending: boolean
  isError: boolean
}

const NONE: readonly PageNode[] = []

/**
 * Données de l'arbre d'un espace : l'arbre complet à plat tant qu'il tient dans la réponse, sinon les enfants
 * demandés au serveur à mesure que l'on déplie (la liste tronquée ne sert plus qu'à retrouver les pages).
 */
export const usePageTreeData = (spaceId: string): TreeData => {
  const query = usePageTreeQuery(spaceId)
  const truncated: boolean = query.data?.truncated ?? false

  return useMemo((): TreeData => {
    const nodes: readonly PageNode[] = query.data?.pages ?? NONE

    return {
      mode: truncated ? 'lazy' : 'full',
      byParent: groupByParent(truncated ? [] : nodes),
      byId: new Map(nodes.map((node: PageNode): [string, PageNode] => [node.id, node])),
      truncated,
      isPending: query.isPending,
      isError: query.isError,
      error: query.error,
      refetch: (): void => void query.refetch(),
    }
    // `query` change à chaque rendu : seules ses valeurs lues décident de la mémoïsation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, query.isPending, query.isError, query.error, truncated])
}

/** Enfants d'un parent : lus du tableau à plat, ou demandés au serveur en mode `lazy`. */
export const useChildren = (data: TreeData, spaceId: string, parentId: string | null): Children => {
  const lazy: boolean = data.mode === 'lazy'
  const query = useQuery<PageChild[], Error>({
    queryKey: SPACE_KEYS.children(spaceId, parentId),
    queryFn: (): Promise<PageChild[]> =>
      parentId === null ? fetchRootPages(spaceId) : fetchPageChildren(parentId),
    enabled: lazy,
  })

  if (!lazy) {
    const entries: PageChild[] = (data.byParent.get(parentId) ?? NONE).map(
      (node: PageNode): PageChild => ({
        ...node,
        hasChildren: (data.byParent.get(node.id)?.length ?? 0) > 0,
      }),
    )

    return { entries, isPending: false, isError: false }
  }

  return { entries: query.data ?? [], isPending: query.isPending, isError: query.isError }
}
