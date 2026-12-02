import { Route, Routes } from 'react-router'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { HomeRedirect } from '@/router/guards/HomeRedirect'
import { rememberConsent } from '@/utils/consentReturn.utils'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const renderHome = (): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="/"
        element={<HomeRedirect />}
      />
      <Route
        path="/projets"
        element={<p>Projets</p>}
      />
      <Route
        path="/assistant/autoriser"
        element={<p>Consentement</p>}
      />
    </Routes>,
  )
}

afterEach(() => {
  window.sessionStorage.clear()
})

describe("l'accueil après la connexion", () => {
  it('ouvre les projets', () => {
    renderHome()

    expect(screen.getByText('Projets')).toBeInTheDocument()
  })

  it("reprend l'écran de consentement laissé pour se connecter", () => {
    rememberConsent('c'.repeat(43))
    renderHome()

    expect(screen.getByText('Consentement')).toBeInTheDocument()
    expect(window.sessionStorage.getItem('jalon.consentReturn')).toBeNull()
  })

  it('ouvre les projets quand la valeur retenue est mal formée, et l oublie', () => {
    window.sessionStorage.setItem('jalon.consentReturn', '//attaquant.example.com/x')
    renderHome()

    expect(screen.getByText('Projets')).toBeInTheDocument()
    expect(window.sessionStorage.getItem('jalon.consentReturn')).toBeNull()
  })
})
