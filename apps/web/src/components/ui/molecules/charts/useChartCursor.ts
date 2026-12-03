// -- Imports bibliothèques --
import { useState, type KeyboardEvent } from 'react'

// -- Imports internes --
import { nearestIndex } from '@/components/ui/molecules/charts/chart.utils'

/** Position active d'un graphique : un rang de catégorie, mené par le pointeur ou par le clavier. */
export type ChartCursor = {
  active: number | null
  onKeyDown: (event: KeyboardEvent<SVGGElement>) => void
  onPointer: (x: number | null) => void
  onFocus: () => void
  onBlur: () => void
}

/**
 * Rang actif d'un graphique de `count` positions. Les flèches le déplacent d'un cran, début et fin le portent aux
 * extrémités, Échap le lâche ; le pointeur désigne la position la plus proche de son abscisse.
 */
export const useChartCursor = (count: number, plotWidth: number): ChartCursor => {
  const [active, setActive] = useState<number | null>(null)

  const move = (next: number): void => setActive(Math.max(0, Math.min(count - 1, next)))

  return {
    active: active !== null && active < count ? active : null,
    onKeyDown: (event: KeyboardEvent<SVGGElement>): void => {
      if (count === 0) {
        return
      }
      const keys: Record<string, () => void> = {
        ArrowRight: (): void => move((active ?? -1) + 1),
        ArrowLeft: (): void => move((active ?? count) - 1),
        Home: (): void => move(0),
        End: (): void => move(count - 1),
        Escape: (): void => setActive(null),
      }
      const handler: (() => void) | undefined = keys[event.key]
      if (handler !== undefined) {
        event.preventDefault()
        handler()
      }
    },
    onPointer: (x: number | null): void =>
      setActive(x === null ? null : nearestIndex(x, count, plotWidth)),
    onFocus: (): void =>
      setActive((current: number | null): number | null => current ?? (count > 0 ? 0 : null)),
    onBlur: (): void => setActive(null),
  }
}
