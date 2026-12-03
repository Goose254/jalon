import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Logo } from '@/components/ui/atoms/brand/Logo'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('Logo', () => {
  it('assemble la marque et le logotype', () => {
    const { container } = renderWithProviders(<Logo />)

    expect(container.querySelector('svg')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Jalon' })).toBeInTheDocument()
  })

  it("plante le piquet quand plant est actif, une seule fois à l'affichage", () => {
    const { container } = renderWithProviders(<Logo plant />)

    expect(container.querySelector('svg')).toHaveClass('jl-plant')
  })

  it('ne réagit au survol que si lively est actif', () => {
    const still = renderWithProviders(<Logo />)
    const lively = renderWithProviders(<Logo lively />)

    expect(still.container.querySelector('[class*="lively"]')).toBeNull()
    expect(lively.container.querySelector('[class*="lively"]')).not.toBeNull()
  })
})
