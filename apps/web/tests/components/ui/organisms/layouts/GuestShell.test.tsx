import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { GuestShell } from '@/components/ui/organisms/layouts/GuestShell'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

describe('GuestShell', () => {
  it("ne propose que les deux entrées de l'espace invité, le nom et la déconnexion", async () => {
    const onSignOut = vi.fn()
    renderWithProviders(
      <GuestShell
        name="Claire Externe"
        onSignOut={onSignOut}
      >
        <p>Contenu</p>
      </GuestShell>,
      '/espace-invite',
    )

    const nav = screen.getByRole('navigation', { name: "Navigation de l'espace invité" })
    const links: string[] = within(nav)
      .getAllByRole('link')
      .map((link: HTMLElement) => link.getAttribute('href') ?? '')
    expect(links).toEqual(['/espace-invite', '/espace-invite/compte'])
    expect(within(nav).getByRole('link', { name: 'Partagé avec vous' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('Claire Externe')).toBeInTheDocument()
    expect(screen.getByText('Invité')).toBeInTheDocument()
    expect(screen.getByText('Contenu')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(onSignOut).toHaveBeenCalledOnce()
  })
})
