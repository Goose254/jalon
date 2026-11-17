import { Route, Routes } from 'react-router'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectsPage } from '@/pages/projects/ProjectsPage'
import { useAuthStore } from '@/store/useAuthStore'
import { mockApi } from '@tests/utils/mockApi'
import { ADMIN_KEYS } from '@tests/utils/mockSession'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const PROJECTS = [
  {
    id: 'p1',
    key: 'ALP',
    name: 'Refonte du portail',
    description: '',
    category: 'Interne',
    lead: { id: 'u1', displayName: 'Ada Admin' },
    archivedAt: null,
    createdAt: '2026-04-02T09:00:00.000Z',
    sprintsEnabled: false,
    permissions: ['project.read', 'project.members.manage'],
  },
  {
    id: 'p2',
    key: 'MOB',
    name: 'Application mobile',
    description: '',
    category: null,
    lead: null,
    archivedAt: null,
    createdAt: '2026-04-02T09:00:00.000Z',
    sprintsEnabled: false,
    permissions: ['project.read'],
  },
]

const signIn = (instancePermissions: string[]): void =>
  useAuthStore.getState().setUser({
    id: 'u1',
    email: 'ada.admin@example.com',
    displayName: 'Ada Admin',
    isInstanceAdmin: false,
    instancePermissions: instancePermissions as never,
  })

beforeEach(() => {
  signIn(ADMIN_KEYS)
})

afterEach(() => {
  vi.unstubAllGlobals()
  useAuthStore.getState().clear()
})

describe('ProjectsPage', () => {
  it('liste les projets avec le rôle déduit des permissions et filtre par recherche', async () => {
    mockApi({ 'GET /api/projects': () => ({ body: { projects: PROJECTS } }) })
    renderWithProviders(<ProjectsPage />)

    const table = await screen.findByRole('table', { name: 'Projets' })
    expect(within(table).getByRole('row', { name: /Refonte du portail/ })).toHaveTextContent(
      'Administrateur',
    )
    expect(within(table).getByRole('row', { name: /Application mobile/ })).toHaveTextContent(
      'Lecteur',
    )

    await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher un projet' }), 'mob')
    expect(within(table).queryByText('Refonte du portail')).not.toBeInTheDocument()
    expect(within(table).getByText('Application mobile')).toBeInTheDocument()
  })

  it("n'offre la création qu'avec instance.projects.create", async () => {
    mockApi({ 'GET /api/projects': () => ({ body: { projects: PROJECTS } }) })
    const { unmount } = renderWithProviders(<ProjectsPage />)
    expect(await screen.findByRole('button', { name: 'Nouveau projet' })).toBeInTheDocument()
    unmount()

    signIn([])
    renderWithProviders(<ProjectsPage />)
    await screen.findByRole('table', { name: 'Projets' })
    expect(screen.queryByRole('button', { name: 'Nouveau projet' })).not.toBeInTheDocument()
  })

  it("explique l'invitation à qui ne peut pas créer, dans l'état vide", async () => {
    signIn([])
    mockApi({ 'GET /api/projects': () => ({ body: { projects: [] } }) })
    renderWithProviders(<ProjectsPage />)

    expect(
      await screen.findByText(/sur invitation d'un administrateur de ce projet/),
    ).toBeInTheDocument()
  })

  it("montre l'échec du chargement et relance", async () => {
    mockApi({ 'GET /api/projects': () => ({ status: 500 }) })
    renderWithProviders(<ProjectsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger les projets')
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})

describe('ProjectPage', () => {
  const renderProject = (): void => {
    renderWithProviders(
      <Routes>
        <Route
          path="/projets/:projectId"
          element={<ProjectPage />}
        />
      </Routes>,
      '/projets/inconnu',
    )
  }

  it.each([404, 403])('montre la même page « introuvable » sur un %s', async (status: number) => {
    mockApi({ 'GET /api/projects/inconnu': () => ({ status, body: { message: 'x' } }) })
    renderProject()

    expect(await screen.findByRole('heading', { name: 'Projet introuvable' })).toBeInTheDocument()
    expect(screen.queryByText(/inconnu/)).not.toBeInTheDocument()
  })

  it('montre un échec avec de quoi réessayer sur une panne du serveur', async () => {
    mockApi({ 'GET /api/projects/inconnu': () => ({ status: 500 }) })
    renderProject()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Projet introuvable' })).not.toBeInTheDocument()
  })
})
