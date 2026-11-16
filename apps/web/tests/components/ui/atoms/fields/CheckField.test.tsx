import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('CheckField', () => {
  it('se coche en cliquant sur son texte', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <CheckField
        label="J'ai enregistré ces codes."
        checked={false}
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByText("J'ai enregistré ces codes."))

    expect(onChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('checkbox', { name: "J'ai enregistré ces codes." })).not.toBeChecked()
  })

  it('affiche sa précision et se fige quand elle est désactivée', async () => {
    const onChange = vi.fn()
    renderWithProviders(
      <CheckField
        label="Administrateur"
        hint="Peut tout voir."
        checked
        disabled
        onChange={onChange}
      />,
    )

    await userEvent.click(screen.getByText('Administrateur'))

    expect(screen.getByText('Peut tout voir.')).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).toBeDisabled()
    expect(onChange).not.toHaveBeenCalled()
  })
})
