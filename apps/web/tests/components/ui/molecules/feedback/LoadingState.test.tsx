import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('LoadingState', () => {
  it.each([
    ['inline', '[data-loader="run"]'],
    ['section', '[data-loader="gauge"]'],
    ['page', '[data-loader="plant"]'],
    ['screen', '[data-loader="wordmark"]'],
    ['long', '[data-loader="path"]'],
  ] as const)('%s choisit son mouvement de la marque', (variant, selector) => {
    renderWithProviders(<LoadingState variant={variant} />)

    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('data-loading-state', variant)
    expect(status.querySelector(selector)).not.toBeNull()
  })

  it("annonce « Chargement en cours » par défaut aux lecteurs d'écran", () => {
    renderWithProviders(<LoadingState variant="page" />)

    expect(screen.getByRole('status')).toHaveTextContent('Chargement en cours')
    expect(screen.getByText('Chargement en cours')).toHaveClass('jl-sr-only')
  })

  it.each(['inline', 'section', 'long'] as const)('%s montre son texte', (variant) => {
    renderWithProviders(
      <LoadingState
        variant={variant}
        label="Chargement des tickets"
      />,
    )

    expect(screen.getByText('Chargement des tickets')).not.toHaveClass('jl-sr-only')
  })

  it("ne garde qu'une seule région de statut, le dessin restant décoratif", () => {
    renderWithProviders(<LoadingState variant="screen" />)

    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.queryByRole('img')).toBeNull()
  })
})
