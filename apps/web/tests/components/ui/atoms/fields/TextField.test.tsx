import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TextField } from '@/components/ui/atoms/fields/TextField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('TextField', () => {
  it("associe l'étiquette au champ", async () => {
    renderWithProviders(<TextField label="Adresse e-mail" />)

    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'ada@example.test')

    expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('ada@example.test')
  })

  it("affiche l'aide et l'erreur, et marque le champ invalide", () => {
    renderWithProviders(
      <TextField
        label="Adresse e-mail"
        hint="Prénom.nom@exemple.fr"
        error="Adresse refusée."
      />,
    )

    expect(screen.getByText('Prénom.nom@exemple.fr')).toBeInTheDocument()
    expect(screen.getByText('Adresse refusée.')).toBeInTheDocument()
    expect(screen.getByLabelText('Adresse e-mail')).toHaveAttribute('aria-invalid', 'true')
  })

  it('désactive le champ', () => {
    renderWithProviders(
      <TextField
        label="Recherche"
        disabled
      />,
    )

    expect(screen.getByLabelText('Recherche')).toBeDisabled()
  })

  it('porte la taille demandée', () => {
    const { container } = renderWithProviders(
      <TextField
        label="Recherche"
        size="sm"
      />,
    )

    expect(container.querySelector('[data-size="sm"]')).toBeInTheDocument()
  })
})
