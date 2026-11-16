// -- Imports internes --
import { MARKER_POINTS } from '@/components/ui/atoms/constants/brand.constants'
import type {
  MarkerPathGeometry,
  MarkerPoint,
  PlacedMarker,
} from '@/components/ui/atoms/types/brand.types'

type Point = [number, number]

/** Arrondit à `digits` décimales pour garder un SVG compact. */
const round = (value: number, digits: number = 1): number => Number(value.toFixed(digits))

/**
 * Calcule le chemin et les repères pour une zone de dessin donnée.
 * Le chemin est une spline de Catmull-Rom convertie en courbes de Bézier : il passe par le pied de chaque repère.
 */
export const buildMarkerPath = (
  width: number,
  height: number,
  scale: number = 0.34,
): MarkerPathGeometry => {
  const points: Point[] = MARKER_POINTS.map((point: MarkerPoint): Point => [
    point.x * width,
    point.y * height,
  ])
  const first: Point = points[0] ?? [0, 0]
  let path: string = `M ${first[0]} ${first[1]}`

  for (let index = 0; index < points.length - 1; index += 1) {
    const before: Point = points[Math.max(0, index - 1)] ?? first
    const from: Point = points[index] ?? first
    const to: Point = points[index + 1] ?? first
    const after: Point = points[Math.min(points.length - 1, index + 2)] ?? first
    const c1x: number = from[0] + (to[0] - before[0]) / 6
    const c1y: number = from[1] + (to[1] - before[1]) / 6
    const c2x: number = to[0] - (after[0] - from[0]) / 6
    const c2y: number = to[1] - (after[1] - from[1]) / 6
    path += ` C ${c1x} ${c1y} ${c2x} ${c2y} ${to[0]} ${to[1]}`
  }

  const base: number = height * scale
  const markers: PlacedMarker[] = MARKER_POINTS.map((point: MarkerPoint): PlacedMarker => {
    const size: number = base * point.scale

    return {
      x: round(point.x * width - size / 2),
      y: round(point.y * height - size * 0.96),
      size: round(size),
    }
  }).reverse()

  return { path, markers }
}
