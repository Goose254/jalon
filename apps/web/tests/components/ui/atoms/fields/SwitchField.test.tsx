import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SwitchField', () => {
  it('bascule en cliquant sur son texte et porte le rôle switch', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <SwitchField
        label="Courriel à l'assignation"
        hint="Envoyé à votre adresse."
        checked={false}
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByText("Courriel à l'assignation"))

    expect(onChange).toHaveBeenCalledWith(true)
    const input = screen.getByRole('switch', { name: "Courriel à l'assignation" })
    expect(input).not.toBeChecked()
    expect(input).toHaveAccessibleDescription('Envoyé à votre adresse.')
  })

  it('se fige quand elle est désactivée', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <SwitchField
        label="Option"
        checked
        disabled
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByText('Option'))

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('switch')).toBeChecked()
  })
})
