// -- Imports bibliothèques --
import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * Largeur utile d'un élément, suivie à chaque changement de taille ; `null` tant qu'elle n'est pas mesurée.
 * Mesurée avant l'affichage : le premier rendu peint déjà la bonne disposition.
 */
export const useElementWidth = (target: RefObject<HTMLElement | null>): number | null => {
  const [width, setWidth] = useState<number | null>(null)

  useLayoutEffect((): (() => void) | undefined => {
    const element: HTMLElement | null = target.current
    if (element === null) {
      return undefined
    }
    const read = (): void => setWidth(element.clientWidth)
    read()
    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer: ResizeObserver = new ResizeObserver(read)
    observer.observe(element)

    return (): void => observer.disconnect()
  }, [target])

  return width
}
