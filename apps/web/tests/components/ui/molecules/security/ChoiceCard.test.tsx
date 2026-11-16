import { useState, type ReactElement } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ChoiceCard } from '@/components/ui/molecules/security/ChoiceCard'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const Harness = (): ReactElement => {
  const [value, setValue] = useState<string>('totp')

  return (
    <div
      role="radiogroup"
      aria-label="Méthode"
    >
      <ChoiceCard
        name="method"
        value="totp"
        checked={value === 'totp'}
        onChange={setValue}
        icon="phone"
        title="Application"
        description="Un code à six chiffres."
      />
      <ChoiceCard
        name="method"
        value="passkey"
        checked={value === 'passkey'}
        onChange={setValue}
        icon="key"
        title="Clé d'accès"
        description="Empreinte ou code PIN."
      />
    </div>
  )
}

describe('ChoiceCard', () => {
  it('se lit comme un bouton radio nommé par son titre et son explication', () => {
    renderWithProviders(<Harness />)

    expect(screen.getByRole('radio', { name: /Application/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Clé d'accès/ })).not.toBeChecked()
    expect(screen.getByText('Empreinte ou code PIN.')).toBeInTheDocument()
  })

  it('change de choix au clic sur la carte entière', async () => {
    renderWithProviders(<Harness />)

    await userEvent.click(screen.getByText('Empreinte ou code PIN.'))

    expect(screen.getByRole('radio', { name: /Clé d'accès/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Application/ })).not.toBeChecked()
  })

  it('se manie aux flèches comme un groupe de boutons radio', async () => {
    renderWithProviders(<Harness />)

    screen.getByRole('radio', { name: /Application/ }).focus()
    await userEvent.keyboard('{ArrowDown}')

    expect(screen.getByRole('radio', { name: /Clé d'accès/ })).toBeChecked()
  })
})
