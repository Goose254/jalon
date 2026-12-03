import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '@/router/AppRoutes'
import { useAuthStore } from '@/store/useAuthStore'
import { ADMIN_ME, mockSessionFetch, USER_ME } from '@tests/utils/mockSession'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe('AppRoutes sans session', () => {
  it.each([
    '/',
    '/projets/JAL-1',
    '/une/page/inconnue',
    '/administration/utilisateurs',
    '/compte/securite',
  ])('renvoie %s vers la connexion', async (route: string): Promise<void> => {
    mockSessionFetch(null)
    renderWithProviders(<AppRoutes />, route)

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Jalon' })).toBeInTheDocument()
  })

  it('affiche la connexion dans la mise en page à deux panneaux, avec son formulaire', async () => {
    mockSessionFetch(null)
    renderWithProviders(<AppRoutes />, '/connexion')

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(screen.getByRole('complementary')).toBeInTheDocument()
    expect(await screen.findByLabelText('Adresse e-mail')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeEnabled()
  })

  it('montre un chargeur discret pendant que la session est demandée', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    )
    renderWithProviders(<AppRoutes />, '/')

    expect(screen.getByRole('status')).toHaveTextContent('Chargement en cours')
  })

  it('propose de réessayer quand le serveur ne répond pas', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')))
    renderWithProviders(<AppRoutes />, '/')

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de joindre le serveur.')

    mockSessionFetch(ADMIN_ME)
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))

    expect(await screen.findByRole('heading', { name: 'Projets' })).toBeInTheDocument()
  })
})

describe('AppRoutes avec session', () => {
  it('renvoie une personne connectée de /connexion vers la liste des projets', async () => {
    mockSessionFetch(USER_ME)
    renderWithProviders(<AppRoutes />, '/connexion')

    expect(await screen.findByRole('heading', { level: 1, name: 'Projets' })).toBeInTheDocument()
  })

  it("renvoie l'accueil vers /projets", async () => {
    mockSessionFetch(USER_ME)
    renderWithProviders(<AppRoutes />, '/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Projets' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Projets' })).toHaveAttribute('aria-current', 'page')
  })

  it("enregistre la personne dans le store d'authentification", async () => {
    mockSessionFetch(ADMIN_ME)
    renderWithProviders(<AppRoutes />, '/')

    await screen.findByRole('heading', { name: 'Projets' })

    await waitFor(() => expect(useAuthStore.getState().user?.displayName).toBe('Camille Laurent'))
  })

  it.each([
    ['/administration/utilisateurs', 'Utilisateurs'],
    ['/administration/journal', "Journal d'audit"],
  ])('ouvre %s à un administrateur', async (route: string, title: string): Promise<void> => {
    mockSessionFetch(ADMIN_ME)
    renderWithProviders(<AppRoutes />, route)

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })

  it.each([
    '/administration/roles',
    '/administration/groupes',
    '/administration/accords',
    '/administration/projets',
  ])('ouvre %s à un administrateur, sur sa propre page', async (route: string): Promise<void> => {
    mockSessionFetch(ADMIN_ME)
    renderWithProviders(<AppRoutes />, route)

    const heading = await screen.findByRole('heading', { level: 1 })

    expect(heading.textContent).not.toBe('Projets')
  })

  it.each([
    '/administration/utilisateurs',
    '/administration/journal',
    '/administration/roles',
    '/administration/groupes',
    '/administration/accords',
    '/administration/projets',
  ])(
    'renvoie %s vers la liste des projets pour une personne sans la clé',
    async (route: string): Promise<void> => {
      mockSessionFetch(USER_ME)
      renderWithProviders(<AppRoutes />, route)

      expect(await screen.findByRole('heading', { level: 1, name: 'Projets' })).toBeInTheDocument()
    },
  )

  it("ouvre une page d'administration avec la seule clé qui la commande", async () => {
    mockSessionFetch({ ...USER_ME, instancePermissions: ['instance.audit.read'] })
    renderWithProviders(<AppRoutes />, '/administration/journal')

    expect(
      await screen.findByRole('heading', { level: 1, name: "Journal d'audit" }),
    ).toBeInTheDocument()
  })

  it("ouvre la sécurité du compte à toute personne connectée, à son adresse d'avant la zone", async () => {
    mockSessionFetch(USER_ME)
    renderWithProviders(<AppRoutes />, '/compte/securite')

    expect(await screen.findByRole('heading', { level: 1, name: 'Mon compte' })).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Sécurité', current: 'page' }),
    ).toBeInTheDocument()
  })

  it("ouvre le profil à l'adresse nue de l'espace « Mon compte »", async () => {
    mockSessionFetch(USER_ME)
    renderWithProviders(<AppRoutes />, '/compte')

    expect(await screen.findByRole('link', { name: 'Profil', current: 'page' })).toBeInTheDocument()
  })

  it('se déconnecte par le menu puis revient à la connexion', async () => {
    const fetchMock = mockSessionFetch(ADMIN_ME)
    renderWithProviders(<AppRoutes />, '/')

    await userEvent.click(await screen.findByRole('button', { name: /Camille Laurent/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }))

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(useAuthStore.getState().user).toBeNull()
  })
})
