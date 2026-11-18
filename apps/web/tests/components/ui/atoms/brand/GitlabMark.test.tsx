import { describe, expect, it } from 'vitest'

import { GitlabMark } from '@/components/ui/atoms/brand/GitlabMark'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('GitlabMark', () => {
  it("dessine une marque décorative, masquée aux lecteurs d'écran", () => {
    const { container } = renderWithProviders(<GitlabMark />)

    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('width', '16')
    expect(svg?.querySelectorAll('path')).toHaveLength(1)
  })

  it('prend la taille demandée', () => {
    const { container } = renderWithProviders(<GitlabMark size={24} />)

    expect(container.querySelector('svg')).toHaveAttribute('height', '24')
  })
})
