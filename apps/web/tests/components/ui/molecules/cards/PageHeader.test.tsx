import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PageHeader', () => {
  it('affiche le titre de niveau 1, la règle rayée, le sous-titre et les actions', () => {
    const { container } = renderWithProviders(
      <PageHeader
        title="Utilisateurs"
        subtitle="Gérez les comptes."
        actions={<button type="button">Inviter</button>}
      />,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Utilisateurs' })).toBeInTheDocument()
    expect(screen.getByText('Gérez les comptes.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inviter' })).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument()
  })

  it('omet le sous-titre et les actions quand ils manquent', () => {
    renderWithProviders(<PageHeader title="Projets" />)

    expect(screen.getByRole('heading', { name: 'Projets' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
