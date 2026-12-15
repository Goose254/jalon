import { Route, Routes } from 'react-router'
import type { ProjectMailView } from '@jalon/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { applyLanguage } from '@/i18n'
import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectMailTab } from '@/pages/projects/settings/mail/ProjectMailTab'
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
  permissions: ['project.read', 'issue.create', 'project.mail.manage'],
}

const type = (id: string, name: string, extra: Record<string, boolean> = {}) => ({
  id,
  name,
  icon: 'task',
  color: 'blue',
  isEpic: false,
  isSubtask: false,
  position: 0,
  issueCount: 0,
  ...extra,
})

const WORKFLOW = {
  types: [type('ty1', 'Tâche'), type('ty2', 'Bug'), type('ty3', 'Epic', { isEpic: true })],
  statuses: [],
  transitions: [],
}

const VIEW: ProjectMailView = {
  enabled: true,
  address: 'jalon+abcdefghijklmnopqrstuvwxyz@example.com',
  typeId: null,
  applyTemplate: true,
  instanceEnabled: true,
}

const renderTab = (
  routes: Record<string, MockHandler> = {},
  permissions: string[] = PROJECT.permissions,
): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi({
    'GET /api/projects/p1': () => ({ body: { ...PROJECT, permissions } }),
    'GET /api/projects/p1/mail': () => ({ body: VIEW }),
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
          path="courriel"
          element={<ProjectMailTab />}
        />
      </Route>
    </Routes>,
    '/projets/p1/courriel',
  )

  return fetchMock
}

afterEach(async () => {
  vi.unstubAllGlobals()
  await applyLanguage('fr')
})

describe('ProjectMailTab', () => {
  it('montre l’adresse à copier, les types proposés sans epic et qui peut écrire', async () => {
    renderTab()

    expect(await screen.findByLabelText('Adresse du projet')).toHaveValue(VIEW.address)
    const select = screen.getByLabelText('Type des tickets créés')
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Type par défaut du projet', 'Tâche', 'Bug'])
    expect(
      screen.getByText(/les membres qui ont le droit de créer des tickets/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copier' })).toBeInTheDocument()
  })

  it('enregistre l’interrupteur et le type choisis', async () => {
    const user = userEvent.setup()
    let sent: unknown = null
    renderTab({
      'PUT /api/projects/p1/mail': (_url: URL, body: unknown) => {
        sent = body

        return { body: { ...VIEW, enabled: false, typeId: 'ty2' } }
      },
    })

    await user.click(await screen.findByRole('switch', { name: 'Créer des tickets par courriel' }))
    await user.selectOptions(screen.getByLabelText('Type des tickets créés'), 'ty2')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    await waitFor(() =>
      expect(sent).toEqual({ enabled: false, typeId: 'ty2', applyTemplate: true }),
    )
  })

  it('régénère l’adresse après confirmation', async () => {
    const user = userEvent.setup()
    const fetchMock = renderTab({
      'POST /api/projects/p1/mail/regenerate': () => ({
        body: { ...VIEW, address: 'jalon+zyxwvutsrqponmlkjihgfedcba@example.com' },
      }),
    })

    await user.click(await screen.findByRole('button', { name: "Régénérer l'adresse" }))
    const dialog = await screen.findByRole('alertdialog', {
      name: "Régénérer l'adresse du projet ?",
    })
    expect(callsTo(fetchMock, 'POST /api/projects/p1/mail/regenerate')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: "Régénérer l'adresse" }))

    expect(
      await screen.findByDisplayValue('jalon+zyxwvutsrqponmlkjihgfedcba@example.com'),
    ).toBeInTheDocument()
  })

  it('prévient quand l’instance n’a pas activé le courriel entrant, sans adresse', async () => {
    renderTab({
      'GET /api/projects/p1/mail': () => ({
        body: { ...VIEW, address: null, instanceEnabled: false },
      }),
    })

    expect(await screen.findByText(/n'est pas activé pour cette instance/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Adresse du projet')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Régénérer l'adresse" })).not.toBeInTheDocument()
  })

  it('renvoie à l’entrée du projet sans le droit', async () => {
    renderTab({}, ['project.read'])

    expect(await screen.findByText('Entrée du projet')).toBeInTheDocument()
  })

  it('parle anglais', async () => {
    await applyLanguage('en')
    renderTab()

    expect(await screen.findByLabelText('Project address')).toHaveValue(VIEW.address)
    expect(screen.getByRole('button', { name: 'Regenerate the address' })).toBeInTheDocument()
  })
})
