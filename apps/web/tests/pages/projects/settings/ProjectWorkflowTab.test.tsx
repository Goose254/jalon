import { Route, Routes } from 'react-router'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectWorkflowTab } from '@/pages/projects/settings/workflow/ProjectWorkflowTab'
import { callsTo, mockApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const PROJECT = {
  id: 'p1',
  key: 'ALP',
  name: 'Refonte du portail',
  description: '',
  category: null,
  lead: null,
  archivedAt: null,
  createdAt: '2026-04-02T09:00:00.000Z',
  sprintsEnabled: false,
  permissions: ['project.read', 'project.workflow.manage'],
}

const WORKFLOW = {
  types: [
    {
      id: 'ty1',
      name: 'Tâche',
      icon: 'task',
      color: 'blue',
      isEpic: false,
      position: 0,
      issueCount: 0,
    },
  ],
  statuses: [
    { id: 's1', name: 'À faire', category: 'todo', position: 0, issueCount: 2 },
    { id: 's2', name: 'Terminé', category: 'done', position: 1, issueCount: 0 },
  ],
  transitions: [
    { id: 'x1', name: 'Terminer', fromStatusId: 's1', toStatusId: 's2', roleIds: ['r1'] },
  ],
}

const ROLES = [
  { id: 'r1', slug: 'project-lead', name: 'Lead', isSystem: true, keys: [], grantable: true },
]

const renderTab = (
  routes: Record<string, MockHandler>,
  permissions = PROJECT.permissions,
): void => {
  mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/workflow': () => ({ body: WORKFLOW }),
    'GET /api/projects/p1/roles': () => ({ body: { roles: ROLES } }),
    ...routes,
  })
  renderWithProviders(
    <Routes>
      <Route
        path="/projets/:projectId"
        element={<ProjectPage />}
      >
        <Route
          index
          element={<p>Entrée du projet</p>}
        />
        <Route
          path="tickets"
          element={<p>Écran des tickets</p>}
        />
        <Route
          path="workflow"
          element={<ProjectWorkflowTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/workflow',
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ProjectWorkflowTab', () => {
  it('écrit les passages en toutes lettres, avec les rôles, et avertit des statuts inatteignables', async () => {
    renderTab({})

    const transitions = await screen.findByRole('table', { name: 'Transitions du projet' })
    const row = within(transitions).getByRole('row', { name: /Terminer/ })
    expect(row).toHaveTextContent('De À faire vers Terminé')
    expect(row).toHaveTextContent('Chef de projet')
    expect(
      screen.getByText(
        'Aucune transition ne mène à « À faire » : personne ne peut y déplacer un ticket.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Aucune transition ne mène à « Terminé »/)).not.toBeInTheDocument()
  })

  it('demande le statut qui reçoit les tickets avant de supprimer, puis le transmet au serveur', async () => {
    const fetchMock = mockApi({
      'GET /api/projects/p1': () => ({ body: PROJECT }),
      'GET /api/projects/p1/workflow': () => ({ body: WORKFLOW }),
      'GET /api/projects/p1/roles': () => ({ body: { roles: ROLES } }),
      'DELETE /api/projects/p1/workflow/statuses/s1': () => ({ status: 204 }),
    })
    renderWithProviders(
      <Routes>
        <Route
          path="/projets/:projectId"
          element={<ProjectPage />}
        >
          <Route
            path="workflow"
            element={<ProjectWorkflowTab />}
          />
        </Route>
      </Routes>,
      '/projets/p1/workflow',
    )

    await userEvent.click(
      await screen.findByRole('button', { name: 'Supprimer le statut À faire' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))
    expect(
      within(dialog).getByText('Choisissez le statut qui reçoit les tickets.'),
    ).toBeInTheDocument()
    expect(callsTo(fetchMock, 'DELETE /api/projects/p1/workflow/statuses/s1')).toHaveLength(0)

    await userEvent.selectOptions(
      within(dialog).getByLabelText(/2 tickets sont dans ce statut/),
      's2',
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    const calls = callsTo(fetchMock, 'DELETE /api/projects/p1/workflow/statuses/s1')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.searchParams.get('moveTo')).toBe('s2')
  })

  it('explique le refus 409 du dernier statut terminé', async () => {
    renderTab({
      'DELETE /api/projects/p1/workflow/statuses/s2': () => ({
        status: 409,
        body: { statusCode: 409, message: 'Conflict', reason: 'last_done_status' },
      }),
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'Supprimer le statut Terminé' }),
    )
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'seul statut de la catégorie Terminé',
    )
  })

  it("renvoie à l'entrée du projet sans le droit de gérer le workflow", async () => {
    renderTab({}, ['project.read'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Statuts du projet' })).not.toBeInTheDocument()
  })

  it("propose la durée d'archivage automatique, « jamais » pour un projet existant, et l'envoie au serveur", async () => {
    const fetchMock = mockApi({
      'GET /api/projects/p1': () => ({ body: PROJECT }),
      'GET /api/projects/p1/workflow': () => ({ body: { ...WORKFLOW, autoArchiveDays: null } }),
      'GET /api/projects/p1/roles': () => ({ body: { roles: ROLES } }),
      'PUT /api/projects/p1/workflow/auto-archive': () => ({ status: 204 }),
    })
    renderWithProviders(
      <Routes>
        <Route
          path="/projets/:projectId"
          element={<ProjectPage />}
        >
          <Route
            path="workflow"
            element={<ProjectWorkflowTab />}
          />
        </Route>
      </Routes>,
      '/projets/p1/workflow',
    )

    const select = await screen.findByLabelText(
      'Archiver automatiquement les tickets terminés depuis',
    )
    expect(select).toHaveValue('')
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Jamais', '7 jours', '14 jours', '30 jours', '90 jours'])
    await userEvent.selectOptions(select, '30')

    const [call] = (fetchMock.mock.calls as [string, RequestInit][]).filter(
      ([url, init]) => init.method === 'PUT' && url.endsWith('/workflow/auto-archive'),
    )
    expect(JSON.parse(call?.[1].body as string)).toEqual({ days: 30 })
  })
})
