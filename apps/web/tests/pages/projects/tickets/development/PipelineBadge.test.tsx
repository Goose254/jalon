import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PipelineBadge } from '@/pages/projects/tickets/view/development/PipelineBadge'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const AT = '2026-11-17T08:00:00.000Z'

describe('PipelineBadge', () => {
  it("nomme l'état en toutes lettres et mène au pipeline", () => {
    renderWithProviders(
      <PipelineBadge
        pipeline={{ status: 'success', webUrl: 'https://gitlab.example.com/p/1', at: AT }}
      />,
    )

    expect(screen.getByRole('link', { name: 'Pipeline : réussi' })).toHaveAttribute(
      'href',
      'https://gitlab.example.com/p/1',
    )
  })

  it("reste du texte sans adresse, et dit « inconnu » pour un statut qu'il ne connaît pas", () => {
    renderWithProviders(
      <PipelineBadge pipeline={{ status: 'nouveau_statut', webUrl: null, at: AT }} />,
    )

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('Pipeline : inconnu')).toBeInTheDocument()
  })
})
