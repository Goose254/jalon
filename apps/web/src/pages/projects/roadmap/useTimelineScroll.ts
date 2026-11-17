// -- Imports bibliothèques --
import { useCallback, useEffect, useRef } from 'react'

// -- Imports internes --
import { LABEL_REM, MONTH_REM } from '@/pages/projects/roadmap/roadmap.constants'
import type {
  RoadmapRange,
  RoadmapZoom,
  TimelineScroll,
} from '@/pages/projects/roadmap/roadmap.types'
import { xOf } from '@/pages/projects/roadmap/roadmap.utils'

/**
 * Défilement de la ligne de temps : aujourd'hui se place au premier tiers de la zone visible à l'ouverture et à
 * chaque changement d'échelle ou de période, et le bouton « Aujourd'hui » y ramène la vue.
 */
export const useTimelineScroll = (
  range: RoadmapRange,
  zoom: RoadmapZoom,
  today: string,
): TimelineScroll => {
  const scrollRef = useRef<HTMLDivElement>(null)
  // Les valeurs de la période, non l'objet : un rendu de plus ne ramène pas la vue sur aujourd'hui.
  const { start: rangeStart, months: rangeMonths } = range

  const toToday = useCallback((): void => {
    const area: HTMLDivElement | null = scrollRef.current
    if (area === null) {
      return
    }
    const rem: number = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const visible: number = area.clientWidth - LABEL_REM * rem
    const x: number = xOf(today, { start: rangeStart, months: rangeMonths })
    area.scrollTo({ left: Math.max(0, x * MONTH_REM[zoom] * rem - visible / 3) })
  }, [rangeStart, rangeMonths, zoom, today])

  useEffect((): void => {
    toToday()
  }, [toToday])

  return { scrollRef, toToday }
}
