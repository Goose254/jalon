import { describe, expect, it } from 'vitest'

import { LogoMark } from '@/components/ui/atoms/brand/LogoMark'
import { POLE_POINTS } from '@/components/ui/atoms/constants/brand.constants'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('LogoMark', () => {
  it('reproduit la géométrie du piquet : quatre bandes, trait de sol, inclinaison de 11 degrés', () => {
    const { container } = renderWithProviders(<LogoMark />)

    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('viewBox', '0 0 32 32')
    expect(svg?.querySelectorAll('rect')).toHaveLength(4)
    expect(svg?.querySelector('polygon')).toHaveAttribute('points', POLE_POINTS)
    expect(svg?.querySelector('g[transform]')).toHaveAttribute('transform', 'rotate(11 16 31.3)')
    expect(svg?.querySelector('path')).toHaveAttribute('d', 'M7 31 H25')
  })

  it('prend la taille demandée et reste décorative', () => {
    const { container } = renderWithProviders(<LogoMark size={16} />)

    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('width', '16')
    expect(svg).toHaveAttribute('height', '16')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })

  it('donne un identifiant de masque propre à chaque instance', () => {
    const { container } = renderWithProviders(
      <>
        <LogoMark />
        <LogoMark />
      </>,
    )

    const ids = Array.from(container.querySelectorAll('clipPath')).map((clip) => clip.id)
    expect(new Set(ids).size).toBe(2)
  })
})
