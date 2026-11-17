// -- Imports bibliothèques --
import {
  closestCenter,
  pointerWithin,
  type Collision,
  type CollisionDetection,
} from '@dnd-kit/core'

/** Types de cibles qui sont des cartes ou des lignes : elles l'emportent sur la zone qui les contient. */
const ITEM_TYPES: readonly string[] = ['card', 'row']

/**
 * Cible d'un dépôt, cherchée dans la géométrie vivante : sous le pointeur, la carte ou la ligne l'emporte sur sa
 * zone ; au clavier, il n'y a pas de pointeur et la cible la plus proche du centre de l'élément tenu gagne.
 */
export const dropCollision: CollisionDetection = (
  args: Parameters<CollisionDetection>[0],
): Collision[] => {
  const hits: Collision[] =
    args.pointerCoordinates === null ? closestCenter(args) : pointerWithin(args)
  const item: Collision | undefined = hits.find((hit: Collision): boolean =>
    ITEM_TYPES.includes(hit.data?.['droppableContainer']?.data?.current?.type),
  )

  return item === undefined ? hits.slice(0, 1) : [item]
}
