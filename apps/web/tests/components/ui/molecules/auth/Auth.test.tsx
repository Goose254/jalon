import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { AuthDivider } from '@/components/ui/molecules/auth/AuthDivider'
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import { PasskeyWaiting } from '@/components/ui/molecules/auth/PasskeyWaiting'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('AuthLinks', () => {
  it('liste des boutons au style de lien et appelle le bon', async () => {
    const first = vi.fn()
    const second = vi.fn()
    renderWithProviders(
      <AuthLinks
        links={[
          { label: 'Premier', onClick: first },
          { label: 'Second', onClick: second },
        ]}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Second' }))

    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()
  })

  it('donne le focus au premier lien sur demande', () => {
    renderWithProviders(
      <AuthLinks
        autoFocusFirst
        links={[
          { label: 'Premier', onClick: vi.fn() },
          { label: 'Second', onClick: vi.fn() },
        ]}
      />,
    )

    expect(screen.getByRole('button', { name: 'Premier' })).toHaveFocus()
  })
})

describe('AuthDivider', () => {
  it('affiche sa légende', () => {
    renderWithProviders(<AuthDivider>ou</AuthDivider>)

    expect(screen.getByText('ou')).toBeInTheDocument()
  })
})

describe('PasskeyWaiting', () => {
  it("annonce l'attente avec sa consigne", () => {
    renderWithProviders(
      <PasskeyWaiting
        title="En attente"
        text="Suivez le navigateur."
      />,
    )

    expect(screen.getByRole('status')).toHaveTextContent('En attenteSuivez le navigateur.')
  })
})
