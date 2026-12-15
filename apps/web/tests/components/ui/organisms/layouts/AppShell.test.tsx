import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { COLOR_SCHEME_STORAGE_KEY } from '@/theme/colorScheme'
import { ADMIN_ME, mockSessionFetch, USER_ME } from '@tests/utils/mockSession'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

/** Rend la coque et attend que la session soit lue : le bouton du menu porte le nom de la personne. */
const renderShell = async (
  route: string = '/',
  name: RegExp = /Camille Laurent|Julien Moreau/,
): Promise<ReturnType<typeof renderWithProviders>> => {
  const result = renderWithProviders(
    <Routes>
      <Route element={<AppShell />}>
        <Route
          path="/"
          element={<p>{"Page d'accueil"}</p>}
        />
        <Route
          path="/administration/utilisateurs"
          element={<p>Page des utilisateurs</p>}
        />
        <Route
          path="/connexion"
          element={<p>Page de connexion</p>}
        />
      </Route>
    </Routes>,
    route,
  )
  await screen.findByRole('button', { name })

  return result
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AppShell', () => {
  it("affiche la navigation de l'espace de travail : Projets, Mes tickets et Documents", async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getByRole('link', { name: 'Projets' })).toHaveAttribute('href', '/projets')
    expect(within(nav).getByRole('link', { name: 'Mes tickets' })).toHaveAttribute(
      'href',
      '/mes-tickets',
    )
    expect(within(nav).getByRole('link', { name: 'Documents' })).toHaveAttribute('href', '/espaces')
    expect(within(nav).queryByText('Bientôt')).not.toBeInTheDocument()
    expect(within(nav).queryByText('Tableaux')).not.toBeInTheDocument()
    expect(within(nav).getByText('Espace de travail')).toBeInTheDocument()
  })

  it("montre le groupe Administration à un administrateur d'instance", async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })

    expect(within(nav).getByText('Administration')).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Utilisateurs' })).toHaveAttribute(
      'href',
      '/administration/utilisateurs',
    )
    expect(within(nav).getByRole('link', { name: "Journal d'audit" })).toHaveAttribute(
      'href',
      '/administration/journal',
    )
  })

  it('masque le groupe Administration aux autres personnes', async () => {
    mockSessionFetch(USER_ME)
    await renderShell()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })

    expect(within(nav).queryByText('Administration')).not.toBeInTheDocument()
    expect(within(nav).getAllByRole('link')).toHaveLength(4)
  })

  it.each([
    ['instance.users.manage', ['Utilisateurs', 'Invités']],
    ['instance.audit.read', ["Journal d'audit"]],
    ['instance.roles.manage', ['Rôles', 'Accords']],
    ['instance.groups.manage', ['Groupes']],
    [
      'instance.projects.administer',
      ["Projets de l'instance", "Espaces de l'instance", 'Pages restreintes sans lecteur'],
    ],
  ])('montre pour %s seulement ses entrées', async (key: string, names: string[]) => {
    mockSessionFetch({ ...USER_ME, instancePermissions: [key] })
    await renderShell()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })
    await within(nav).findByText('Administration')

    expect(
      within(nav)
        .getAllByRole('link')
        .map((link: HTMLElement) => link.textContent)
        .filter(
          (text: string | null) =>
            text !== 'Accueil' &&
            text !== 'Projets' &&
            text !== 'Mes tickets' &&
            text !== 'Documents',
        ),
    ).toEqual(names)
  })

  it("garde le groupe Administration caché sans aucune clé d'administration", async () => {
    mockSessionFetch({ ...USER_ME, instancePermissions: ['instance.projects.create'] })
    await renderShell()

    const nav = await screen.findByRole('navigation', { name: 'Navigation principale' })

    expect(within(nav).queryByText('Administration')).not.toBeInTheDocument()
  })

  it("marque l'entrée active avec aria-current", async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell('/administration/utilisateurs')

    const link = await screen.findByRole('link', { name: 'Utilisateurs' })

    expect(link).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: "Journal d'audit" })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it("affiche le fil d'Ariane de la page, dont la dernière entrée est courante", async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell('/administration/utilisateurs')

    const crumbs = await screen.findByRole('navigation', { name: "Fil d'Ariane" })

    expect(
      within(crumbs)
        .getAllByRole('listitem')
        .map((item: HTMLElement) => item.textContent),
    ).toEqual(['Administration', 'Utilisateurs'])
    expect(within(crumbs).getByText('Utilisateurs')).toHaveAttribute('aria-current', 'page')
  })

  it('offre la recherche et la cloche des notifications, actives', async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    expect(
      await screen.findByRole('combobox', { name: 'Rechercher dans les tickets et les pages' }),
    ).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeEnabled()
  })

  it('ouvre le menu utilisateur : Mon profil, Sécurité, Se déconnecter', async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    await userEvent.click(await screen.findByRole('button', { name: /Camille Laurent/ }))

    expect(await screen.findByText('camille.laurent@example.com')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Mon profil' })).toHaveAttribute(
      'href',
      '/compte/profil',
    )
    expect(screen.getByRole('menuitem', { name: 'Sécurité' })).toHaveAttribute(
      'href',
      '/compte/securite',
    )
    expect(screen.getByRole('menuitem', { name: 'Se déconnecter' })).toBeInTheDocument()
  })

  it('ferme la session puis renvoie vers la connexion', async () => {
    const fetchMock = mockSessionFetch(ADMIN_ME)
    await renderShell()

    await userEvent.click(await screen.findByRole('button', { name: /Camille Laurent/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Se déconnecter' }))

    await waitFor(() => expect(screen.getByText('Page de connexion')).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('mémorise le choix de thème dans localStorage', async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    await userEvent.click(await screen.findByRole('button', { name: /Camille Laurent/ }))
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Sombre' }))

    expect(window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe('dark')
    expect(screen.getByRole('menuitemradio', { name: 'Sombre' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    expect(screen.getByRole('menuitemradio', { name: 'Clair' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it("rend la page courante dans la zone principale, avec un lien d'évitement", async () => {
    mockSessionFetch(ADMIN_ME)
    await renderShell()

    expect(await screen.findByRole('main')).toHaveTextContent("Page d'accueil")
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toHaveAttribute(
      'href',
      '#contenu',
    )
  })
})
