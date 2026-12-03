import { Route, Routes } from 'react-router'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AccountArea } from '@/pages/account/AccountArea'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderArea = (route: string): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/compte"
        element={<AccountArea />}
      >
        <Route
          path="profil"
          element={<p>Contenu du profil</p>}
        />
        <Route
          path="securite"
          element={<p>Contenu de la sécurité</p>}
        />
      </Route>
    </Routes>,
    route,
  )
}

describe('espace « Mon compte »', () => {
  it('a un titre de page et une navigation à quatre sections, la courante marquée', () => {
    renderArea('/compte/securite')

    expect(screen.getByRole('heading', { name: 'Mon compte', level: 1 })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Sections du compte' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Profil', 'Sécurité', 'Notifications', 'Préférences'])
    expect(within(nav).getByRole('link', { name: 'Sécurité' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: 'Profil' })).toHaveAttribute(
      'href',
      '/compte/profil',
    )
    expect(screen.getByText('Contenu de la sécurité')).toBeInTheDocument()
  })
})
