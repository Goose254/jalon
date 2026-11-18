// -- Imports internes --
import type { DropPosition } from '@/pages/spaces/tree/tree.types'
import type { MovePageInput, PageNode } from '@/types/spaces/spaces.types'

/** Part haute de la ligne qui place avant, part basse qui place après ; le milieu place dedans. */
const EDGE: number = 0.3

/** Pages groupées par parent, dans l'ordre des rangs. */
export const groupByParent = (nodes: readonly PageNode[]): Map<string | null, PageNode[]> => {
  const groups: Map<string | null, PageNode[]> = new Map()
  for (const node of nodes) {
    const siblings: PageNode[] | undefined = groups.get(node.parentId)
    if (siblings === undefined) {
      groups.set(node.parentId, [node])
    } else {
      siblings.push(node)
    }
  }
  groups.forEach((siblings: PageNode[]): void => {
    siblings.sort((a: PageNode, b: PageNode): number =>
      a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0,
    )
  })

  return groups
}

/** Identifiants des ancêtres d'une page, du plus proche au plus lointain. */
export const ancestorIdsOf = (byId: ReadonlyMap<string, PageNode>, pageId: string): string[] => {
  const ids: string[] = []
  let current: PageNode | undefined = byId.get(pageId)
  while (
    current?.parentId !== null &&
    current?.parentId !== undefined &&
    !ids.includes(current.parentId)
  ) {
    ids.push(current.parentId)
    current = byId.get(current.parentId)
  }

  return ids
}

/** Vrai quand `candidate` est la page `ancestor` elle-même ou l'une de ses descendantes. */
export const isInside = (
  byId: ReadonlyMap<string, PageNode>,
  candidate: string,
  ancestor: string,
): boolean => candidate === ancestor || ancestorIdsOf(byId, candidate).includes(ancestor)

/** Zone d'une ligne sous le pointeur, d'après sa position verticale relative. */
export const positionOf = (pointerY: number, top: number, height: number): DropPosition => {
  const fraction: number = height <= 0 ? 0.5 : (pointerY - top) / height
  if (fraction < EDGE) {
    return 'before'
  }

  return fraction > 1 - EDGE ? 'after' : 'inside'
}

/** Déplacement qu'un dépôt sur `target` demande. */
export const moveOfDrop = (
  pageId: string,
  target: PageNode,
  position: DropPosition,
): MovePageInput => {
  if (position === 'inside') {
    return { pageId, parentId: target.id, placement: { at: 'bottom' } }
  }

  return {
    pageId,
    parentId: target.parentId,
    placement: position === 'before' ? { before: target.id } : { after: target.id },
  }
}

/** Déplacement d'une page d'un cran parmi ses sœurs ; nul quand elle est déjà au bord. */
export const shiftOf = (
  page: PageNode,
  siblings: readonly PageNode[],
  direction: -1 | 1,
): MovePageInput | null => {
  const index: number = siblings.findIndex((sibling: PageNode): boolean => sibling.id === page.id)
  const neighbour: PageNode | undefined = siblings[index + direction]
  if (index === -1 || neighbour === undefined) {
    return null
  }

  return {
    pageId: page.id,
    parentId: page.parentId,
    placement: direction === -1 ? { before: neighbour.id } : { after: neighbour.id },
  }
}

/** Natures de restriction nommées par le refus d'un déplacement. */
export const lostKindsOf = (error: unknown): string[] => {
  const payload: unknown = (error as { payload?: unknown } | null)?.payload
  if (typeof payload !== 'object' || payload === null || !('kinds' in payload)) {
    return []
  }
  const kinds: unknown = payload.kinds

  return Array.isArray(kinds)
    ? kinds.filter((kind: unknown): kind is string => typeof kind === 'string')
    : []
}
