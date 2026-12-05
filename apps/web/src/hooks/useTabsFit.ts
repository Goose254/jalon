// -- Imports bibliothèques --
import { useLayoutEffect, useState } from 'react'

// -- Imports internes --
import type { TabsFitOptions } from '@/hooks/types'

/**
 * Nombre d'onglets qui tiennent dans la barre, d'après la rangée de mesure ; le reste va dans « Plus ». Faute de place,
 * la largeur de l'onglet actif est réservée d'abord et le compte porte sur les autres onglets, dans l'ordre.
 */
const countFitting = (
  bar: HTMLElement,
  ghost: HTMLElement,
  count: number,
  active: number,
): number => {
  const cells: HTMLElement[] = Array.from(ghost.children) as HTMLElement[]
  const widths: number[] = cells
    .slice(0, count)
    .map((cell: HTMLElement): number => cell.offsetWidth)
  const more: number = cells[count]?.offsetWidth ?? 0
  const gap: number = parseFloat(getComputedStyle(ghost).columnGap) || 0
  const available: number = bar.clientWidth
  const total: number = widths.reduce((sum: number, width: number): number => sum + width, 0)
  if (total + gap * Math.max(count - 1, 0) <= available) {
    return count
  }
  let used: number = more + (widths[active] === undefined ? 0 : gap + widths[active])
  let fitting: number = 0
  for (const width of widths.filter((_: number, index: number): boolean => index !== active)) {
    if (used + gap + width > available) {
      break
    }
    used += gap + width
    fitting += 1
  }

  return fitting
}

/**
 * Nombre d'onglets visibles dans une barre : tous tant qu'ils tiennent, sinon, en plus de l'onglet actif, ceux qui
 * laissent la place du bouton « Plus ». Mesuré avant l'affichage, puis à chaque rendu et à chaque changement de
 * largeur.
 */
export const useTabsFit = ({ bar, ghost, count, active }: TabsFitOptions): number => {
  const [fitting, setFitting] = useState<number>(count)

  useLayoutEffect((): (() => void) | undefined => {
    const barElement: HTMLElement | null = bar.current
    const ghostElement: HTMLElement | null = ghost.current
    if (barElement === null || ghostElement === null) {
      return undefined
    }
    const update = (): void => setFitting(countFitting(barElement, ghostElement, count, active))
    update()
    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer: ResizeObserver = new ResizeObserver(update)
    observer.observe(barElement)
    observer.observe(ghostElement)

    return (): void => observer.disconnect()
  }, [bar, ghost, count, active])

  return Math.min(fitting, count)
}
