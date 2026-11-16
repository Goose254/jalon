import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('CopyField', () => {
  it('affiche la valeur en lecture seule sous son étiquette', () => {
    renderWithProviders(
      <CopyField
        label="Lien d'invitation"
        value="https://jalon.test/invitation/abc"
        hint="Valable 72 heures."
      />,
    )

    const input = screen.getByLabelText("Lien d'invitation")
    expect(input).toHaveValue('https://jalon.test/invitation/abc')
    expect(input).toHaveAttribute('readonly')
    expect(screen.getByText('Valable 72 heures.')).toBeInTheDocument()
  })

  it('copie la valeur puis confirme', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <CopyField
        label="Lien d'invitation"
        value="https://jalon.test/invitation/abc"
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Copier' }))

    expect(await screen.findByRole('button', { name: 'Copié' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('https://jalon.test/invitation/abc')
  })
})
