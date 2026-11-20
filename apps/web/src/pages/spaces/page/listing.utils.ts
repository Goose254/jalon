// -- Imports internes --
import type { ListingOrder, ListingSort } from '@/types/spaces/spaces.types'

/** Les ordres proposés pour la liste d'un dossier, sous la forme `critère:sens`. */
export const LISTING_ORDERS: readonly string[] = [
  'manual:asc',
  'title:asc',
  'title:desc',
  'updated:desc',
  'updated:asc',
]

/** L'ordre d'une valeur de la liste de choix ; la place choisie à la main pour une valeur inconnue. */
export const orderOfValue = (value: string): ListingOrder => {
  const [sort, order] = value.split(':')

  return LISTING_ORDERS.includes(value)
    ? { sort: sort as ListingSort, order: order === 'desc' ? 'desc' : 'asc' }
    : { sort: 'manual', order: 'asc' }
}
