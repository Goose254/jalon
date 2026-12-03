import { Route, Routes, useLocation } from 'react-router'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ShellKeyboard } from '@/components/ui/organisms/command/ShellKeyboard'
import { useDisplayStore } from '@/store/useDisplayStore'
import { mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ME = {
  id: 'u1',
  email: 'camille.laurent@example.com',
  displayName: 'Camille Laurent',
  isInstanceAdmin: false,
  instancePermissions: [],
}

const PROJECTS = [
  {
    id: 'p1',
    key: 'ALP',
    name: 'Refonte du portail',
    description: '',
    category: null,
    lead: null,
    archivedAt: null,
    createdAt: '2026-11-01T08:00:00.000Z',
    sprintsEnabled: false,
    permissions: ['project.read', 'issue.create'],
  },
  {
    id: 'p2',
    key: 'BET',
    name: 'Application mobile',
    description: '',
    category: null,
    lead: null,
    archivedAt: null,
    createdAt: '2026-11-02T08:00:00.000Z',
    sprintsEnabled: false,
    permissions: ['project.read', 'issue.create'],
  },
]

const RECENTS = [
  {
    kind: 'issue',
    viewedAt: '2026-12-01T09:00:00.000Z',
    id: 'i1',
    key: 'ALP-4',
    number: 4,
    title: 'Page de connexion',
    status: { id: 's1', name: 'En cours', category: 'in_progress' },
    projectId: 'p1',
    projectKey: 'ALP',
    projectName: 'Refonte du portail',
  },
]

const Where = (): React.ReactElement => (
  <p data-testid="where">{useLocation().pathname + useLocation().search}</p>
)

const routes = () =>
  mockApi({
    'GET /api/auth/me': () => ({ body: ME }),
    'GET /api/projects': () => ({ body: { projects: PROJECTS } }),
    'GET /api/recents': () => ({ body: { items: RECENTS } }),
    'GET /api/search': () => ({ body: { results: [] } }),
  })

const renderShell = (route: string = '/accueil'): void => {
  renderWithProviders(
    <Routes>
      <Route
        path="*"
        element={
          <>
            <button type="button">Avant</button>
            <ShellKeyboard />
            <Where />
          </>
        }
      />
    </Routes>,
    route,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
  useDisplayStore.setState({ shortcutsEnabled: true })
})

describe('palette de commandes', () => {
  it("s'ouvre avec Ctrl+K, montre les récents d'abord, et un projet s'ouvre au clavier seul", async () => {
    routes()
    renderShell()

    await userEvent.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox')

    expect(input).toHaveFocus()
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /ALP-4 Page de connexion/ })).toBeInTheDocument(),
    )
    const options = screen.getAllByRole('option')

    expect(options[0]).toHaveTextContent('ALP-4 Page de connexion')

    await userEvent.keyboard('portail')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option').id)
    await userEvent.keyboard('{Enter}')

    expect(screen.getByTestId('where')).toHaveTextContent('/projets/p1/tickets')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('les flèches parcourent la liste sans quitter le champ, et Entrée ouvre le choix', async () => {
    routes()
    renderShell()
    await userEvent.keyboard('{Control>}k{/Control}')
    await screen.findByRole('option', { name: /ALP-4/ })

    await userEvent.keyboard('{ArrowDown}')

    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('combobox')).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{Enter}')

    expect(screen.getByTestId('where')).toHaveTextContent('/projets/p1/tickets/4')
  })

  it("une clé de ticket saisie propose de l'ouvrir par le lien court", async () => {
    routes()
    renderShell()
    await userEvent.keyboard('{Control>}k{/Control}')
    await screen.findByRole('combobox')

    await userEvent.keyboard('alp-12')
    await userEvent.keyboard('{Enter}')

    expect(screen.getByTestId('where')).toHaveTextContent('/t/ALP-12')
  })

  it("Échap referme la palette et rend le focus à ce qui l'avait avant", async () => {
    routes()
    renderShell()
    const before = screen.getByRole('button', { name: 'Avant' })
    before.focus()

    await userEvent.keyboard('{Control>}k{/Control}')
    await screen.findByRole('combobox')
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument())
    expect(before).toHaveFocus()
  })

  it('le focus reste piégé dans la boîte : Tab ne sort pas de la palette', async () => {
    routes()
    renderShell()
    await userEvent.keyboard('{Control>}k{/Control}')
    await screen.findByRole('combobox')

    await userEvent.tab()
    await userEvent.tab()

    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
  })

  it("« c » hors d'un projet demande le projet, dans un projet ouvre la création de ce projet", async () => {
    routes()
    renderShell()

    await userEvent.keyboard('c')
    expect(await screen.findByRole('option', { name: /Refonte du portail/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Application mobile/ })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}{Enter}')

    expect(screen.getByTestId('where')).toHaveTextContent('/projets/p2/tickets?creer=1')
  })

  it("« ? » montre l'aide, qui liste les raccourcis et coupe ceux d'une touche", async () => {
    routes()
    renderShell()

    await userEvent.keyboard('?')
    const dialog = await screen.findByRole('dialog', { name: 'Raccourcis clavier' })

    expect(dialog).toHaveTextContent('Ouvrir la palette de commandes')
    expect(dialog).toHaveTextContent('Créer un ticket')
    await userEvent.click(screen.getByRole('switch', { name: /Activer les raccourcis/ }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.keyboard('?')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('jalon.shortcuts')).toBe('off')
    // Ctrl+K reste actif.
    await userEvent.keyboard('{Control>}k{/Control}')
    expect(await screen.findByRole('combobox')).toBeInTheDocument()
  })

  it('g puis a, p, t naviguent, jamais pendant la frappe dans le champ de la palette', async () => {
    routes()
    renderShell('/projets')

    await userEvent.keyboard('ga')
    expect(screen.getByTestId('where')).toHaveTextContent('/accueil')
    await userEvent.keyboard('gt')
    expect(screen.getByTestId('where')).toHaveTextContent('/mes-tickets')

    await userEvent.keyboard('{Control>}k{/Control}')
    await screen.findByRole('combobox')
    await userEvent.keyboard('gp')

    expect(screen.getByTestId('where')).toHaveTextContent('/mes-tickets')
    expect(screen.getByRole('combobox')).toHaveValue('gp')
  })
})
