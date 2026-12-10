import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectTemplatesTab } from '@/pages/projects/settings/templates/ProjectTemplatesTab'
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
  permissions: ['project.read', 'issue.create', 'project.templates.manage'],
}

const TEMPLATES = [
  {
    id: 't1',
    name: 'Anomalie',
    summary: 'Pour signaler un défaut',
    typeId: 'ty1',
    titlePrefix: '[Bug] ',
    description: null,
    priority: 'high',
    labels: ['qa'],
    isDefault: true,
    position: 0,
  },
  {
    id: 't2',
    name: 'Incident',
    summary: '',
    typeId: 'ty1',
    titlePrefix: '',
    description: null,
    priority: null,
    labels: [],
    isDefault: false,
    position: 1,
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
      isSubtask: false,
      position: 0,
      issueCount: 0,
    },
  ],
  statuses: [],
  transitions: [],
}

const renderTab = (
  routes: Record<string, MockHandler> = {},
  templates: unknown[] = TEMPLATES,
  permissions: string[] = PROJECT.permissions,
): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/issue-templates': () => ({ body: { templates } }),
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
          path="modeles"
          element={<ProjectTemplatesTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/modeles',
  )

  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ProjectTemplatesTab', () => {
  it('liste les modèles avec leur type, leur phrase et la pastille du défaut', async () => {
    renderTab()

    const table = await screen.findByRole('table', { name: 'Modèles de ticket du projet' })
    const first = within(table).getByRole('row', { name: /Anomalie/ })
    expect(first).toHaveTextContent('Par défaut')
    expect(first).toHaveTextContent('Pour signaler un défaut')
    expect(first).toHaveTextContent('Bug')
    expect(within(table).getByRole('row', { name: /Incident/ })).not.toHaveTextContent('Par défaut')
  })

  it('explique à quoi sert un modèle quand le projet n en a aucun', async () => {
    renderTab({}, [])

    expect(await screen.findByText('Aucun modèle')).toBeInTheDocument()
    expect(screen.getByText(/évite de réécrire la même structure/)).toBeInTheDocument()
  })

  it('crée un modèle depuis la boîte d édition et envoie le corps complet', async () => {
    let sent: unknown = null
    renderTab({
      'POST /api/projects/p1/issue-templates': (_url: URL, body: unknown) => {
        sent = body

        return { status: 201, body: { ...TEMPLATES[1], id: 't3', name: 'Demande' } }
      },
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Ajouter un modèle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter un modèle' })
    await userEvent.type(within(dialog).getByLabelText('Nom'), 'Demande')
    await userEvent.type(within(dialog).getByLabelText('Début du titre'), 'DEM - ')
    await userEvent.selectOptions(within(dialog).getByLabelText('Priorité'), 'Haute')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ajouter' }))

    await waitFor(() =>
      expect(sent).toEqual({
        name: 'Demande',
        summary: '',
        typeId: 'ty1',
        titlePrefix: 'DEM - ',
        description: null,
        priority: 'high',
        labels: [],
        isDefault: false,
      }),
    )
  })

  it('refuse un nom vide et signale un nom déjà pris sous le champ', async () => {
    renderTab({
      'PATCH /api/projects/p1/issue-templates/t2': () => ({
        status: 409,
        body: { statusCode: 409, message: 'Conflict', reason: 'name_taken' },
      }),
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'Modifier le modèle Incident' }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Modifier le modèle' })
    const name = within(dialog).getByLabelText('Nom')
    await userEvent.clear(name)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(dialog).findByText('Saisissez le nom du modèle.')).toBeInTheDocument()

    await userEvent.type(name, 'Anomalie')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(dialog).findByText(/Ce nom est déjà utilisé/)).toBeInTheDocument()
  })

  it('duplique un modèle sous un nouveau nom, sans le défaut', async () => {
    renderTab()

    await userEvent.click(await screen.findByRole('button', { name: 'Actions du modèle Anomalie' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Dupliquer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Dupliquer le modèle' })

    expect(within(dialog).getByLabelText('Nom')).toHaveValue('Anomalie (copie)')
    expect(within(dialog).getByLabelText('Début du titre')).toHaveValue('[Bug] ')
    expect(
      within(dialog).getByRole('checkbox', { name: /Modèle par défaut de ce type/ }),
    ).not.toBeChecked()
  })

  it('retire le défaut depuis le menu de la ligne', async () => {
    const fetchMock = renderTab({
      'PUT /api/projects/p1/issue-templates/t1/default': () => ({
        body: { ...TEMPLATES[0], isDefault: false },
      }),
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Actions du modèle Anomalie' }))
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Ne plus utiliser par défaut' }),
    )

    await waitFor(() =>
      expect(
        (fetchMock.mock.calls as [string, RequestInit | undefined][]).some(
          ([input, init]: [string, RequestInit | undefined]): boolean =>
            input.endsWith('/issue-templates/t1/default') &&
            init?.body === JSON.stringify({ isDefault: false }),
        ),
      ).toBe(true),
    )
  })

  it("renvoie à l'entrée du projet sans le droit de gérer les modèles", async () => {
    renderTab({}, TEMPLATES, ['project.read', 'issue.create'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })
})
