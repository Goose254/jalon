// -- Imports bibliothèques --
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

// -- Imports internes --
import { chartGeometry } from '@/components/ui/molecules/charts/chart.utils'
import type { ChartGeometry } from '@/components/ui/molecules/types/chart.types'

/**
 * Géométrie d'un graphique d'après la taille réelle de sa boîte : le dessin est tracé à l'échelle 1, si bien que le
 * texte et les traits gardent leur taille quelle que soit la largeur. La hauteur vient des jetons du thème.
 */
export const useChartGeometry = (): {
  canvasRef: RefObject<HTMLDivElement | null>
  geometry: ChartGeometry
} => {
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)

  useLayoutEffect((): (() => void) | undefined => {
    const element: HTMLDivElement | null = canvasRef.current
    if (element === null) {
      return undefined
    }
    const read = (): void =>
      setSize(
        (current: { width: number; height: number } | null): { width: number; height: number } =>
          current?.width === element.clientWidth && current.height === element.clientHeight
            ? current
            : { width: element.clientWidth, height: element.clientHeight },
      )
    read()
    if (typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer: ResizeObserver = new ResizeObserver(read)
    observer.observe(element)

    return (): void => observer.disconnect()
  }, [])

  const usable: boolean = size !== null && size.width > 0 && size.height > 0

  return {
    canvasRef,
    geometry: usable ? chartGeometry(size?.width, size?.height) : chartGeometry(),
  }
}
