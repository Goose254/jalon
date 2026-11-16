import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PasswordField', () => {
  it("masque la saisie puis l'affiche à la demande", async () => {
    renderWithProviders(
      <PasswordField
        label="Mot de passe"
        defaultValue="printemps-bleu"
      />,
    )

    const input = screen.getByLabelText('Mot de passe')
    expect(input).toHaveAttribute('type', 'password')

    await userEvent.click(
      screen.getByRole('button', { name: 'Afficher ou masquer le mot de passe' }),
    )

    expect(input).toHaveAttribute('type', 'text')
  })

  it("affiche l'aide sous le champ", () => {
    renderWithProviders(
      <PasswordField
        label="Mot de passe"
        hint="12 caractères minimum."
      />,
    )

    expect(screen.getByText('12 caractères minimum.')).toBeInTheDocument()
  })
})
