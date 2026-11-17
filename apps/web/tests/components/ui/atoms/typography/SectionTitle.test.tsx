import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SectionTitle', () => {
  it.each([2, 3, 4] as const)('rend un titre de niveau %i', (level) => {
    renderWithProviders(<SectionTitle level={level}>Membres</SectionTitle>)

    expect(screen.getByRole('heading', { name: 'Membres', level })).toBeInTheDocument()
  })

  it("garde l'identifiant et la classe de mise en page", () => {
    renderWithProviders(
      <SectionTitle
        level={2}
        id="titre"
        className="mise-en-page"
      >
        Membres
      </SectionTitle>,
    )

    const title = screen.getByRole('heading', { name: 'Membres' })
    expect(title).toHaveAttribute('id', 'titre')
    expect(title).toHaveClass('mise-en-page')
  })

  it('un titre masqué reste dans l arbre d accessibilité', () => {
    renderWithProviders(
      <SectionTitle
        level={2}
        hidden
      >
        Tableau
      </SectionTitle>,
    )

    expect(screen.getByRole('heading', { name: 'Tableau' })).toHaveClass('jl-sr-only')
  })
})
