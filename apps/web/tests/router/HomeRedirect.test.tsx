import { Route, Routes } from 'react-router'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HomeRedirect } from '@/router/guards/HomeRedirect'
import { RequireSession } from '@/router/guards/RequireSession'
import { useAuthStore } from '@/store/useAuthStore'
import { rememberConsent } from '@/utils/consentReturn.utils'
import { rememberReturnTo } from '@/utils/returnTo.utils'
import { mockSessionFetch, USER_ME } from '@tests/utils/mockSession'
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

/** L'accueil derrière la garde des routes privées, comme dans l'application : la session est lue avant lui. */
const renderSignedIn = (route: string = '/'): void => {
  renderWithProviders(
    <Routes>
      <Route element={<RequireSession />}>
        <Route
          path="/"
          element={<HomeRedirect />}
        />
        <Route
          path="/projets"
          element={<p>Projets</p>}
        />
        <Route
          path="/projets/:projectId/tickets/:number"
          element={<p>Ticket</p>}
        />
        <Route
          path="/assistant/autoriser"
          element={<p>Consentement</p>}
        />
      </Route>
      <Route
        path="/connexion"
        element={<p>Connexion</p>}
      />
    </Routes>,
    route,
  )
}

const page = (path: string): { pathname: string; search: string; hash: string } => {
  const url = new URL(path, window.location.origin)

  return { pathname: url.pathname, search: url.search, hash: url.hash }
}

afterEach(() => {
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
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

  it('reprend la page quittée par la même personne, une seule fois', async () => {
    mockSessionFetch(USER_ME)
    rememberReturnTo(page('/projets/abc/tickets/12?vue=1#c'), USER_ME.id)
    renderSignedIn()

    expect(await screen.findByText('Ticket')).toBeInTheDocument()
    expect(window.sessionStorage.getItem('jalon.returnTo')).toBeNull()
  })

  it('ouvre la page de départ quand un autre compte avait quitté la page', async () => {
    mockSessionFetch(USER_ME)
    rememberReturnTo(page('/projets/abc/tickets/12'), 'autre')
    renderSignedIn()

    expect(await screen.findByText('Projets')).toBeInTheDocument()
  })

  it("préfère l'écran de consentement et oublie aussi la page quittée", async () => {
    mockSessionFetch(USER_ME)
    rememberConsent('c'.repeat(43))
    rememberReturnTo(page('/projets/abc/tickets/12'), USER_ME.id)
    renderSignedIn()

    expect(await screen.findByText('Consentement')).toBeInTheDocument()
    expect(window.sessionStorage.getItem('jalon.returnTo')).toBeNull()
  })

  it('retient la page demandée sans session, puis envoie à la connexion', async () => {
    mockSessionFetch(null)
    renderSignedIn('/projets/abc/tickets/12?vue=1#c')

    expect(await screen.findByText('Connexion')).toBeInTheDocument()
    expect(JSON.parse(window.sessionStorage.getItem('jalon.returnTo') ?? '{}')).toMatchObject({
      path: '/projets/abc/tickets/12?vue=1#c',
      userId: null,
    })
  })
})
