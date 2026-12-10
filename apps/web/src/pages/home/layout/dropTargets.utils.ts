// -- Imports bibliothèques --
import {
  closestCenter,
  pointerWithin,
  type Collision,
  type CollisionDetection,
} from '@dnd-kit/core'

/** Préfixe des zones de dépôt des colonnes ; les blocs y sont désignés par leur clé. */
export const COLUMN_DROP: string = 'column-'

/** Colonne désignée par une zone de dépôt ; nulle pour un bloc. */
export const columnOfDrop = (id: string): 0 | 1 | null =>
  id === `${COLUMN_DROP}0` ? 0 : id === `${COLUMN_DROP}1` ? 1 : null

/**
 * Cible d'un dépôt d'après la position courante du pointeur : le bloc sous le pointeur l'emporte sur la colonne qui
 * le contient ; hors de toute zone, la plus proche.
 */
export const homeDropCollision: CollisionDetection = (
  args: Parameters<CollisionDetection>[0],
): Collision[] => {
  const hits: Collision[] = pointerWithin(args)
  const block: Collision | undefined = hits.find(
    (hit: Collision): boolean => columnOfDrop(String(hit.id)) === null,
  )
  if (block !== undefined) {
    return [block]
  }

  return hits.length > 0 ? hits : closestCenter(args)
}
