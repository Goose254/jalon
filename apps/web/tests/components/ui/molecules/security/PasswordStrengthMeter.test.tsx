import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PasswordStrengthMeter } from '@/components/ui/molecules/security/PasswordStrengthMeter'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('PasswordStrengthMeter', () => {
  it("expose le niveau et la phrase aux lecteurs d'écran", () => {
    renderWithProviders(
      <PasswordStrengthMeter
        level={2}
        label="Force : correcte"
        meterLabel="Force du mot de passe"
      />,
    )

    const meter = screen.getByRole('meter', { name: 'Force du mot de passe' })
    expect(meter).toHaveAttribute('aria-valuenow', '2')
    expect(meter).toHaveAttribute('aria-valuemax', '4')
    expect(meter).toHaveAttribute('aria-valuetext', 'Force : correcte')
    expect(meter.children).toHaveLength(4)
    expect(screen.getByText('Force : correcte')).toHaveAttribute('aria-live', 'polite')
  })

  it('porte le niveau en attribut pour que le style colore les barres', () => {
    renderWithProviders(
      <PasswordStrengthMeter
        level={4}
        label="Force : excellente"
        meterLabel="Force"
      />,
    )

    expect(screen.getByRole('meter')).toHaveAttribute('data-level', '4')
  })
})
