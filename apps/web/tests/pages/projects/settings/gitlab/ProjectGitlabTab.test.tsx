import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectGitlabTab } from '@/pages/projects/settings/gitlab/ProjectGitlabTab'
import { useAuthStore } from '@/store/useAuthStore'
import { AUTOMATION, LINK } from '@tests/utils/gitlabFixtures'
import { callsTo, mockApi, restoreApi, type MockHandler } from '@tests/utils/mockApi'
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
  permissions: ['project.read', 'project.settings.manage', 'project.workflow.manage'],
}

const GITLAB = '/api/projects/p1/gitlab'

const render = (
  routes: Record<string, MockHandler>,
  permissions: string[] = PROJECT.permissions,
) => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    [`GET ${GITLAB}/links`]: () => ({ body: { links: [LINK] } }),
    [`GET ${GITLAB}/links/l1/health`]: () => ({ body: { state: 'ok' } }),
    [`GET ${GITLAB}/automations`]: () => ({
      body: {
        automations: [AUTOMATION],
        links: [{ id: 'l1', repository: 'equipe/portail', enabled: true, webhook: true }],
      },
    }),
    [`GET ${GITLAB}/events/dead`]: () => ({ body: { events: [] } }),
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
          path="gitlab"
          element={<ProjectGitlabTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/gitlab',
  )

  return fetchMock
}

beforeEach(() => {
  useAuthStore.setState({ user: null })
})
afterEach(restoreApi)

describe('ProjectGitlabTab', () => {
  it('montre les trois sections à qui gère les réglages et le workflow', async () => {
    render({})

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Dépôts liés' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Automatisations' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Événements en échec' }),
    ).toBeInTheDocument()
  })

  it('ne montre que les règles, en lecture seule, sans le droit de gérer les réglages ni le workflow', async () => {
    render({}, ['project.read', 'project.settings.manage'])

    expect(
      await screen.findByRole('table', { name: "Règles d'automatisation" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Seules les personnes qui gèrent le workflow/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ajouter une règle' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Modifier la règle/ })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Active' })).toBeNull()
  })

  it("sans le droit de gérer les réglages, ni dépôts ni événements ; les règles s'écrivent", async () => {
    const fetchMock = render({}, ['project.read', 'project.workflow.manage'])

    expect(await screen.findByRole('button', { name: 'Ajouter une règle' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Dépôts liés' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Événements en échec' })).toBeNull()
    expect(callsTo(fetchMock, `GET ${GITLAB}/links`)).toHaveLength(0)
    expect(callsTo(fetchMock, `GET ${GITLAB}/events/dead`)).toHaveLength(0)
  })

  it("renvoie à l'entrée du projet sans aucun des deux droits", async () => {
    render({}, ['project.read'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })

  it('lit la santé de chaque lien, avec une explication quand elle est mauvaise', async () => {
    render({ [`GET ${GITLAB}/links/l1/health`]: () => ({ body: { state: 'hook_disabled' } }) })

    expect(await screen.findByText('Webhook inactif')).toBeInTheDocument()
    expect(screen.getByText(/GitLab a désactivé le webhook/)).toBeInTheDocument()
  })

  it("une santé qui échoue n'empêche pas le reste de la ligne", async () => {
    render({ [`GET ${GITLAB}/links/l1/health`]: () => ({ status: 502, body: {} }) })

    expect(await screen.findByText('Non vérifié')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'equipe/portail' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    )
  })

  it("montre le résultat d'une resynchronisation, et la limite de débit", async () => {
    const user = userEvent.setup()
    let limited = false
    render({
      [`POST ${GITLAB}/links/l1/reconcile`]: () =>
        limited ? { status: 429, body: {} } : { body: { mergeRequests: 1, tags: 2, since: null } },
    })

    await user.click(await screen.findByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Resynchroniser' }))
    expect(
      await screen.findByText(
        'Resynchronisation de equipe/portail terminée : 1 merge request relue et 2 étiquettes relues.',
      ),
    ).toBeInTheDocument()

    limited = true
    await user.click(screen.getByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Resynchroniser' }))
    expect(await screen.findByText(/Trop de demandes en peu de temps/)).toBeInTheDocument()
  })

  it('règle une release sur un lien', async () => {
    const user = userEvent.setup()
    const fetchMock = render({ [`PATCH ${GITLAB}/links/l1`]: () => ({ body: LINK }) })

    await user.click(await screen.findByRole('switch', { name: 'Lire les releases' }))

    await waitFor(() => expect(callsTo(fetchMock, `PATCH ${GITLAB}/links/l1`)).toHaveLength(1))
    const patch = (fetchMock.mock.calls as [string, RequestInit][]).find(
      ([, init]) => init?.method === 'PATCH',
    )
    expect(JSON.parse(patch![1].body as string)).toEqual({ syncReleasesIn: true })
  })

  it("montre que le webhook est resté sur GitLab quand le retrait n'a pas pu l'enlever", async () => {
    const user = userEvent.setup()
    render({ [`DELETE ${GITLAB}/links/l1`]: () => ({ body: { hookRemoved: false } }) })

    await user.click(await screen.findByRole('button', { name: /Actions du dépôt/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Délier le dépôt' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/Le webhook sera supprimé sur GitLab/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Délier' }))

    expect(await within(dialog).findByText(/le webhook y est resté/)).toBeInTheDocument()
  })

  it("explique à un non-administrateur qu'aucune connexion n'existe", async () => {
    const user = userEvent.setup()
    render({ [`GET ${GITLAB}/connections`]: () => ({ body: { connections: [] } }) })

    await user.click(await screen.findByRole('button', { name: 'Lier un dépôt' }))

    const dialog = await screen.findByRole('dialog', { name: 'Lier un dépôt GitLab' })
    expect(
      await within(dialog).findByText(/Demandez à un administrateur de l'instance/),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole('link')).toBeNull()
  })

  it("renvoie un administrateur vers les intégrations quand aucune connexion n'existe", async () => {
    const user = userEvent.setup()
    useAuthStore.setState({
      user: {
        id: 'a1',
        email: 'ada@example.com',
        displayName: 'Ada',
        isInstanceAdmin: true,
        instancePermissions: ['instance.integrations.manage'],
      },
    })
    render({ [`GET ${GITLAB}/connections`]: () => ({ body: { connections: [] } }) })

    await user.click(await screen.findByRole('button', { name: 'Lier un dépôt' }))

    const dialog = await screen.findByRole('dialog', { name: 'Lier un dépôt GitLab' })
    expect(
      await within(dialog).findByRole('link', { name: 'Ouvrir les intégrations' }),
    ).toHaveAttribute('href', '/administration/integrations')
  })

  it('explique les refus du lien près du champ du projet', async () => {
    const user = userEvent.setup()
    render({
      [`GET ${GITLAB}/connections`]: () => ({
        body: { connections: [{ id: 'k1', name: 'N', baseUrl: 'https://gitlab.example.com' }] },
      }),
      [`POST ${GITLAB}/links`]: () => ({ status: 409, body: { reason: 'gitlab_link_exists' } }),
    })

    await user.click(await screen.findByRole('button', { name: 'Lier un dépôt' }))
    const dialog = await screen.findByRole('dialog', { name: 'Lier un dépôt GitLab' })
    await user.type(await within(dialog).findByLabelText('Projet GitLab'), 'equipe/portail')
    await user.click(within(dialog).getByRole('button', { name: 'Lier le dépôt' }))

    expect(
      await within(dialog).findByText('Ce dépôt GitLab est déjà lié à ce projet.'),
    ).toBeInTheDocument()
  })

  it('rejoue un événement abandonné et le dit', async () => {
    const user = userEvent.setup()
    let dead = [
      {
        id: 'e1',
        linkId: 'l1',
        repository: 'equipe/portail',
        kind: 'merge_request',
        receivedAt: '2026-11-15T08:30:00.000Z',
        attempts: 6,
        error: 'gitlab_unreachable',
      },
    ]
    render({
      [`GET ${GITLAB}/events/dead`]: () => ({ body: { events: dead } }),
      [`POST ${GITLAB}/events/e1/replay`]: () => {
        dead = []

        return { body: { id: 'e1', state: 'pending' } }
      },
    })

    expect(await screen.findByText('1 événement')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /Rejouer/ }))

    expect(await screen.findByText(/a été remis dans la file/)).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('1 événement')).toBeNull())
    expect(screen.getByText('Aucun événement en échec')).toBeInTheDocument()
  })
})
