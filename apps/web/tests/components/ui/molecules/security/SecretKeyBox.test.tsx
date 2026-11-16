import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { SecretKeyBox } from '@/components/ui/molecules/security/SecretKeyBox'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('SecretKeyBox', () => {
  it('groupe la clé par quatre et copie la valeur brute', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <SecretKeyBox
        value="JBSWY3DPEHPK3PXP"
        labels={{ copy: 'Copier la clé', copied: 'Clé copiée' }}
      />,
    )

    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copier la clé' }))

    expect(await screen.findByRole('button', { name: 'Clé copiée' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('JBSWY3DPEHPK3PXP')
  })
})
