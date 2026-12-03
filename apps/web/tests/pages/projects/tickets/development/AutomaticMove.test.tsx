import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AutomaticMove } from '@/pages/projects/tickets/view/history/AutomaticMove'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const SOURCE = {
  iid: 12,
  title: 'ALP-2 Page de connexion',
  url: 'https://gitlab.example.com/m/12',
  repository: 'equipe/portail',
  wipLimitExceeded: false,
}

describe('AutomaticMove', () => {
  it('nomme le statut, la merge request et le dépôt, avec la marque GitLab', () => {
    const { container } = renderWithProviders(
      <AutomaticMove
        source={SOURCE}
        status="Terminé"
      />,
    )

    expect(container).toHaveTextContent(
      'Déplacé automatiquement vers Terminé par la merge request !12 ALP-2 Page de connexion (equipe/portail)',
    )
    expect(screen.getByRole('link', { name: '!12 ALP-2 Page de connexion' })).toHaveAttribute(
      'href',
      'https://gitlab.example.com/m/12',
    )
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('garde la merge request en texte sans adresse', () => {
    renderWithProviders(
      <AutomaticMove
        source={{ ...SOURCE, url: null }}
        status="Terminé"
      />,
    )

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('!12 ALP-2 Page de connexion')).toBeInTheDocument()
  })

  it("dit que la limite d'en-cours est dépassée quand la règle a déplacé malgré elle", () => {
    const { container } = renderWithProviders(
      <AutomaticMove
        source={{ ...SOURCE, wipLimitExceeded: true }}
        status="En cours"
      />,
    )

    expect(container).toHaveTextContent(
      "La limite d'en-cours de la colonne est dépassée par cette règle.",
    )
  })

  it('ne dit rien de la limite quand elle tient', () => {
    const { container } = renderWithProviders(
      <AutomaticMove
        source={SOURCE}
        status="En cours"
      />,
    )

    expect(container).not.toHaveTextContent('limite')
  })
})
