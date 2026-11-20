import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/router/AppRoutes'
import { mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  restoreApi()
  vi.unstubAllGlobals()
})

const notInstalled = { 'GET /api/instance': () => ({ body: { configured: false } }) }

describe('RequireInstance : instance non installée', () => {
  it.each(['/', '/connexion', '/projets', '/administration/parametres', '/une/page/inconnue'])(
    '%s montre la page neutre, sans lien',
    async (route: string): Promise<void> => {
      mockApi(notInstalled)
      renderWithProviders(<AppRoutes />, route)

      expect(
        await screen.findByRole('heading', { name: 'Instance non configurée' }),
      ).toBeInTheDocument()
      expect(screen.queryAllByRole('link')).toHaveLength(0)
      expect(document.body.textContent?.toLowerCase()).not.toContain('installation')
    },
  )

  it("laisse passer l'adresse d'une invitation", async () => {
    mockApi({
      ...notInstalled,
      'GET /api/auth/me': () => ({ status: 401 }),
      'GET /api/auth/methods': () => ({ body: { password: true, gitlab: false } }),
      'GET /api/auth/invitations/jeton': () => ({ status: 404 }),
    })
    renderWithProviders(<AppRoutes />, '/invitation/jeton')

    expect(await screen.findByRole('heading', { name: /Lien/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Instance non configurée' })).toBeNull()
  })

  it("laisse passer l'installation elle-même", async () => {
    mockApi(notInstalled)
    renderWithProviders(<AppRoutes />, '/installation')

    expect(
      await screen.findByRole('heading', { name: "Lien d'installation requis" }),
    ).toBeInTheDocument()
  })

  it("propose de réessayer quand l'état de l'instance n'est pas lisible", async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')))
    renderWithProviders(<AppRoutes />, '/')

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de joindre le serveur.')
  })
})
