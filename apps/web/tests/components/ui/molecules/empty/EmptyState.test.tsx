import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('EmptyState', () => {
  it("affiche l'illustration, le titre, la phrase et les actions", () => {
    const { container } = renderWithProviders(
      <EmptyState
        title="Aucun projet pour l'instant"
        description="Rien n'existe encore."
        actions={<button type="button">Créer</button>}
      />,
    )

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(
      screen.getByRole('heading', { level: 2, name: "Aucun projet pour l'instant" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Rien n'existe encore.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Créer' })).toBeInTheDocument()
  })

  it('omet phrase et actions quand elles manquent', () => {
    renderWithProviders(<EmptyState title="Vide" />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
