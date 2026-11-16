import { describe, expect, it } from 'vitest'

import { MARKER_POINTS } from '@/components/ui/atoms/constants/brand.constants'
import { buildMarkerPath } from '@/components/ui/atoms/utils/markerPath.utils'

describe('buildMarkerPath', () => {
  it('renvoie un repère par point, du plus lointain au plus proche', () => {
    const { markers } = buildMarkerPath(480, 520, 0.2)

    expect(markers).toHaveLength(MARKER_POINTS.length)
    expect(markers[0]?.size).toBeLessThan(markers[markers.length - 1]?.size ?? 0)
  })

  it('part du pied du repère le plus proche et finit au pied du plus lointain', () => {
    const { path } = buildMarkerPath(100, 200)

    expect(path.startsWith('M 20 188')).toBe(true)
    expect(path.endsWith('51 82')).toBe(true)
  })

  it("met la taille du repère le plus proche à l'échelle de la hauteur", () => {
    const { markers } = buildMarkerPath(480, 520, 0.2)

    expect(markers[markers.length - 1]?.size).toBe(104)
  })
})
