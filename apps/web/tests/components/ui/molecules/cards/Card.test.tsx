import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('Card', () => {
  it('affiche titre, phrase, action et contenu', () => {
    renderWithProviders(
      <Card
        title="Mot de passe"
        description="Modifié le 3 mars 2026"
        action={<button type="button">Modifier</button>}
      >
        <CardBody>Contenu libre</CardBody>
      </Card>,
    )

    expect(screen.getByRole('heading', { name: 'Mot de passe', level: 2 })).toBeInTheDocument()
    expect(screen.getByText('Modifié le 3 mars 2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument()
    expect(screen.getByText('Contenu libre')).toBeInTheDocument()
  })

  it("descend d'un niveau quand la carte est une sous-section", () => {
    renderWithProviders(
      <Card
        title="Description"
        headingLevel={3}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Description', level: 3 })).toBeInTheDocument()
  })

  it('pose une pastille à côté du titre', () => {
    renderWithProviders(
      <Card
        title="Événements"
        titleBadge={<span>3 événements</span>}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Événements', level: 2 })).toBeInTheDocument()
    expect(screen.getByText('3 événements')).toBeInTheDocument()
  })

  it('empile des lignes avec libellé, précision et action', () => {
    renderWithProviders(
      <Card title="Clés d'accès">
        <CardRow
          icon="key"
          label="MacBook de Sophie"
          sublabel="Ajoutée le 12 mai 2026"
          action={<button type="button">Supprimer</button>}
        />
      </Card>,
    )

    expect(screen.getByText('MacBook de Sophie')).toBeInTheDocument()
    expect(screen.getByText('Ajoutée le 12 mai 2026')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument()
  })
})
