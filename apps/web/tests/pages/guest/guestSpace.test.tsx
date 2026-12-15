import { Route, Routes } from 'react-router'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GUEST_ROUTE } from '@/router/guestRoutes'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const ME = {
  kind: 'guest',
  displayName: 'Claire Externe',
  email: 'claire@example.test',
  language: 'fr',
  emails: true,
}

const TICKET = {
  shareId: 's1',
  level: 'comment',
  key: 'ACME-12',
  title: 'Livrer la maquette',
  description: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: '@Ada Admin relit ACME-3' }] }],
  },
  typeName: 'Tâche',
  statusName: 'En cours',
  statusCategory: 'in_progress',
  priority: 'high',
  dueDate: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
  projectName: 'Acme',
  assigneeName: 'Ada Admin',
}

const renderGuest = (route: string) =>
  renderWithProviders(
    <Routes>
      {GUEST_ROUTE}
      <Route
        path="/"
        element={<p>Accueil des membres</p>}
      />
      <Route
        path="/connexion"
        element={<p>Connexion</p>}
      />
    </Routes>,
    route,
  )

describe('espace invité', () => {
  // La zone de commentaire écoute le chargement des polices, absent de jsdom.
  beforeEach(() => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        check: (): boolean => true,
        ready: Promise.resolve(),
      },
    })
  })
  afterEach(() => restoreApi())

  it("liste ce qui est partagé, n'appelle que des routes de l'invité", async () => {
    const fetchMock = mockApi({
      'GET /api/guest/me': () => ({ body: ME }),
      'GET /api/guest/items': () => ({
        body: {
          items: [
            {
              shareId: 's1',
              kind: 'ticket',
              key: 'ACME-12',
              title: 'Livrer la maquette',
              scopeName: 'Acme',
              level: 'comment',
              updatedAt: '2026-12-02T10:00:00.000Z',
            },
          ],
        },
      }),
    })
    renderGuest('/espace-invite')

    expect(await screen.findByRole('link', { name: /Livrer la maquette/ })).toHaveAttribute(
      'href',
      '/espace-invite/tickets/s1',
    )
    const paths: string[] = (fetchMock.mock.calls as [string][]).map(
      ([input]: [string]) => new URL(input, 'http://localhost').pathname,
    )
    expect(paths.every((path: string) => path.startsWith('/api/guest/'))).toBe(true)
  })

  it('montre un état vide sans partage', async () => {
    mockApi({
      'GET /api/guest/me': () => ({ body: ME }),
      'GET /api/guest/items': () => ({ body: { items: [] } }),
    })
    renderGuest('/espace-invite')

    expect(
      await screen.findByText("Rien n'est partagé avec vous pour l'instant"),
    ).toBeInTheDocument()
  })

  it('renvoie un membre vers son accueil et une session absente vers la connexion', async () => {
    mockApi({ 'GET /api/guest/me': () => ({ status: 403, body: { statusCode: 403 } }) })
    const member = renderGuest('/espace-invite')
    expect(await screen.findByText('Accueil des membres')).toBeInTheDocument()
    member.unmount()

    mockApi({ 'GET /api/guest/me': () => ({ status: 401, body: { statusCode: 401 } }) })
    renderGuest('/espace-invite')
    expect(await screen.findByText('Connexion')).toBeInTheDocument()
  })

  it('lit un ticket partagé et envoie un commentaire en texte simple', async () => {
    const fetchMock = mockApi({
      'GET /api/guest/me': () => ({ body: ME }),
      'GET /api/guest/tickets/s1': () => ({ body: TICKET }),
      'GET /api/guest/tickets/s1/comments': () => ({
        body: {
          comments: [
            {
              id: 'c1',
              authorName: 'Ada Admin',
              from: 'team',
              own: false,
              body: {
                type: 'doc',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bonjour' }] }],
              },
              createdAt: '2026-12-02T10:00:00.000Z',
            },
          ],
        },
      }),
      'POST /api/guest/tickets/s1/comments': (_url: URL, body: unknown) => ({
        body: {
          id: 'c2',
          authorName: 'Claire Externe',
          from: 'guest',
          own: true,
          body: { type: 'doc', content: [] },
          createdAt: '2026-12-03T10:00:00.000Z',
          echo: body,
        },
      }),
    })
    renderGuest('/espace-invite/tickets/s1')

    expect(await screen.findByRole('heading', { name: 'Livrer la maquette' })).toBeInTheDocument()
    expect(screen.getByText('En cours')).toBeInTheDocument()
    expect(screen.getByText('@Ada Admin relit ACME-3')).toBeInTheDocument()
    expect(await screen.findByText('Bonjour')).toBeInTheDocument()
    expect(screen.getByText('Équipe')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Ajouter un commentaire' }), 'Merci !')
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await waitFor(() =>
      expect(callsTo(fetchMock, 'POST /api/guest/tickets/s1/comments')).toHaveLength(1),
    )
  })

  it("ne propose pas de commentaire en lecture seule et dit qu'un élément retiré n'est plus disponible", async () => {
    mockApi({
      'GET /api/guest/me': () => ({ body: ME }),
      'GET /api/guest/tickets/s1': () => ({ body: { ...TICKET, level: 'read' } }),
      'GET /api/guest/tickets/s1/comments': () => ({ body: { comments: [] } }),
    })
    const view = renderGuest('/espace-invite/tickets/s1')
    expect(
      await screen.findByText('Vous pouvez lire ce ticket, sans le commenter.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Envoyer' })).not.toBeInTheDocument()
    view.unmount()

    mockApi({
      'GET /api/guest/me': () => ({ body: ME }),
      'GET /api/guest/tickets/s2': () => ({ status: 404, body: { statusCode: 404 } }),
    })
    renderGuest('/espace-invite/tickets/s2')
    expect(await screen.findByText("Cet élément n'est pas disponible")).toBeInTheDocument()
  })
})
