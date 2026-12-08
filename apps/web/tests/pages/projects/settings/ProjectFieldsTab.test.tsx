import { Route, Routes } from 'react-router'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectFieldsTab } from '@/pages/projects/settings/fields/ProjectFieldsTab'
import { mockApi, type MockHandler } from '@tests/utils/mockApi'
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
  permissions: ['project.read', 'project.fields.manage'],
}

const FIELDS = [
  {
    id: 'f1',
    key: 'urgence',
    name: 'Urgence',
    kind: 'select',
    required: true,
    position: 0,
    typeIds: [],
    archived: false,
    options: [{ id: 'o1', label: 'Forte', position: 0, archived: false }],
  },
  {
    id: 'f2',
    key: 'note',
    name: 'Note interne',
    kind: 'long_text',
    required: false,
    position: 1,
    typeIds: ['ty1'],
    archived: false,
    options: [],
  },
  {
    id: 'f3',
    key: 'ancien',
    name: 'Ancien champ',
    kind: 'number',
    required: false,
    position: 2,
    typeIds: [],
    archived: true,
    options: [],
  },
]

const WORKFLOW = {
  types: [
    {
      id: 'ty1',
      name: 'Bug',
      icon: 'bug',
      color: 'red',
      isEpic: false,
      position: 0,
      issueCount: 0,
    },
  ],
  statuses: [],
  transitions: [],
}

const renderTab = (
  routes: Record<string, MockHandler> = {},
  permissions = PROJECT.permissions,
): void => {
  mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/fields': () => ({ body: { fields: FIELDS } }),
    'GET /api/projects/p1/workflow': () => ({ body: WORKFLOW }),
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
          path="champs"
          element={<ProjectFieldsTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/champs',
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ProjectFieldsTab', () => {
  it('liste le genre en toutes lettres, les types visés et les champs archivés à part', async () => {
    renderTab()

    const table = await screen.findByRole('table', { name: 'Champs personnalisés du projet' })
    expect(within(table).getByRole('row', { name: /Urgence/ })).toHaveTextContent('Choix unique')
    expect(within(table).getByRole('row', { name: /Urgence/ })).toHaveTextContent('Tous les types')
    expect(within(table).getByRole('row', { name: /Note interne/ })).toHaveTextContent('Texte long')
    expect(within(table).getByRole('row', { name: /Note interne/ })).toHaveTextContent('Bug')
    expect(within(table).queryByText('Ancien champ')).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('table', { name: 'Champs personnalisés archivés' })).getByText(
        'Ancien champ',
      ),
    ).toBeInTheDocument()
  })

  it("n'offre les options qu'aux champs à choix", async () => {
    renderTab()

    await screen.findByRole('table', { name: 'Champs personnalisés du projet' })
    expect(
      screen.getByRole('button', { name: 'Gérer les options du champ Urgence' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Gérer les options du champ Note interne' }),
    ).not.toBeInTheDocument()
  })

  it("conseille d'archiver quand le champ est utilisé", async () => {
    renderTab({
      'DELETE /api/projects/p1/fields/f1': () => ({
        status: 409,
        body: { statusCode: 409, message: 'Conflict', reason: 'field_in_use' },
      }),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Supprimer le champ Urgence' }))
    const dialog = await screen.findByRole('alertdialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Supprimer' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Archivez-le plutôt')
  })

  it("renvoie à l'entrée du projet sans le droit de gérer les champs", async () => {
    renderTab({}, ['project.read'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })
})
