import { describe, expect, it } from 'vitest'

import { clampOffset, coverScale, cropRect } from '@/components/ui/molecules/fields/imageCrop.utils'

describe('cadrage carré', () => {
  it("le zoom de départ montre le plus grand carré centré de l'image", () => {
    expect(cropRect(400, 300, 200, 1, 0, 0)).toEqual({ x: 50, y: 0, size: 300 })
    expect(cropRect(300, 400, 200, 1, 0, 0)).toEqual({ x: 0, y: 50, size: 300 })
  })

  it('agrandir réduit la partie montrée autour du centre', () => {
    expect(cropRect(400, 400, 200, 2, 0, 0)).toEqual({ x: 100, y: 100, size: 200 })
  })

  it("déplacer l'image vers la droite montre une partie plus à gauche", () => {
    const rect = cropRect(400, 400, 200, 2, 50, 0)

    expect(rect.x).toBe(50)
    expect(rect.size).toBe(200)
  })

  it("ne laisse jamais un bord vide : le décalage est borné par ce que l'image déborde", () => {
    const scale = coverScale(400, 400, 200) * 2

    expect(clampOffset(500, 400, 200, scale)).toBe(100)
    expect(clampOffset(-500, 400, 200, scale)).toBe(-100)
    expect(clampOffset(10, 400, 200, 0.5)).toBe(0)
  })
})
