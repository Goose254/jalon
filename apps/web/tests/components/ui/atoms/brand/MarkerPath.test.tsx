import { describe, expect, it } from 'vitest'

import { MarkerPath } from '@/components/ui/atoms/brand/MarkerPath'
import { MARKER_POINTS } from '@/components/ui/atoms/constants/brand.constants'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('MarkerPath', () => {
  it('place un repère par point du chemin, décoratif', () => {
    const { container } = renderWithProviders(
      <MarkerPath
        width={480}
        height={520}
      />,
    )

    expect(container.querySelectorAll('use')).toHaveLength(MARKER_POINTS.length)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 480 520')
  })

  it("trace la ligne d'horizon seulement sur demande", () => {
    const { container, rerender } = renderWithProviders(
      <MarkerPath
        width={420}
        height={200}
        horizon
      />,
    )
    const withHorizon = container.querySelectorAll('svg > path').length

    rerender(
      <MarkerPath
        width={420}
        height={200}
      />,
    )

    expect(withHorizon).toBe(2)
  })
})
