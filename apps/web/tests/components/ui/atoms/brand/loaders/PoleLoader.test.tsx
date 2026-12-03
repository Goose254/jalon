import { describe, expect, it } from 'vitest'

import { PoleLoader } from '@/components/ui/atoms/brand/loaders/PoleLoader'
import { POLE_POINTS, POLE_RUN_BANDS } from '@/components/ui/atoms/constants/brand.constants'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PoleLoader', () => {
  it.each(['run', 'gauge', 'plant'] as const)(
    'dessine le piquet de la marque, décoratif, pour %s',
    (variant) => {
      const { container } = renderWithProviders(<PoleLoader variant={variant} />)

      const svg = container.querySelector('svg')
      expect(svg).toHaveAttribute('data-loader', variant)
      expect(svg).toHaveAttribute('aria-hidden', 'true')
      expect(svg).toHaveAttribute('viewBox', '0 0 32 32')
      expect(svg?.querySelector('polygon')).toHaveAttribute('points', POLE_POINTS)
      expect(svg?.querySelector('g[transform]')).toHaveAttribute('transform', 'rotate(11 16 31.3)')
    },
  )

  it('garde les quatre bandes de la marque pour la mire et le piquet planté', () => {
    const { container } = renderWithProviders(<PoleLoader variant="gauge" />)

    expect(container.querySelectorAll('rect')).toHaveLength(4)
  })

  it("dessine des bandes égales sur une période de plus que le piquet pour qu'elles défilent", () => {
    const { container } = renderWithProviders(<PoleLoader variant="run" />)

    expect(container.querySelectorAll('rect')).toHaveLength(POLE_RUN_BANDS.length)
    const tops = POLE_RUN_BANDS.map((band) => band.y)
    expect(Math.min(...tops)).toBeLessThan(0)
    expect(Math.max(...tops) + 7 - 14).toBeGreaterThan(31.3)
  })

  it('prend la taille demandée', () => {
    const { container } = renderWithProviders(
      <PoleLoader
        variant="run"
        size={16}
      />,
    )

    expect(container.querySelector('svg')).toHaveAttribute('width', '16')
  })
})
