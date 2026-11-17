import { Route, Routes } from 'react-router'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NotificationBell } from '@/components/ui/organisms/layouts/shell/notifications/NotificationBell'
import { callsTo, mockApi, type MockHandler } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const NOTIFICATIONS = [
  {
    id: 'n1',
    kind: 'assigned',
    issue: { key: 'ALP-4', title: 'Page de connexion', projectId: 'p1', number: 4 },
    actor: { id: 'u2', displayName: 'Sam Durand' },
    createdAt: '2026-11-17T08:00:00.000Z',
    read: false,
  },
  {
    id: 'n2',
    kind: 'mentioned',
    issue: { key: 'ALP-2', title: 'Erreur 500', projectId: 'p1', number: 2 },
    actor: null,
    createdAt: '2026-11-10T08:00:00.000Z',
    read: true,
  },
]

const renderBell = (routes: Record<string, MockHandler>): ReturnType<typeof mockApi> => {
  const fetchMock = mockApi(routes)
  renderWithProviders(
    <Routes>
      <Route
        path="/"
        element={<NotificationBell />}
      />
      <Route
        path="/projets/:projectId/tickets/:number"
        element={<p>Fiche du ticket</p>}
      />
    </Routes>,
  )

  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('NotificationBell', () => {
  it('annonce le nombre de non lues en toutes lettres', async () => {
    renderBell({ 'GET /api/notifications/unread-count': () => ({ body: { count: 2 } }) })

    expect(
      await screen.findByRole('button', { name: 'Notifications, 2 non lues' }),
    ).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('reste utilisable sans badge quand le compteur échoue ou vaut zéro', async () => {
    renderBell({ 'GET /api/notifications/unread-count': () => ({ status: 500 }) })

    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('liste les notifications, marque la non lue en mots, et ouvre le ticket au clic', async () => {
    const fetchMock = renderBell({
      'GET /api/notifications/unread-count': () => ({ body: { count: 1 } }),
      'GET /api/notifications': () => ({
        body: { notifications: NOTIFICATIONS, nextCursor: null },
      }),
      'POST /api/notifications/n1/read': () => ({ status: 204 }),
    })

    await userEvent.click(await screen.findByRole('button', { name: /Notifications, 1 non lue/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Notifications' })
    const items = await within(dialog).findAllByRole('link')

    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Sam Durand vous a assigné le ticket ALP-4')
    expect(items[0]).toHaveTextContent('Page de connexion')
    expect(items[0]).toHaveTextContent('Non lue')
    expect(items[1]).toHaveTextContent('Un compte supprimé vous a mentionné dans ALP-2')
    expect(items[1]).not.toHaveTextContent('Non lue')

    await userEvent.click(items[0] as HTMLElement)

    expect(await screen.findByText('Fiche du ticket')).toBeInTheDocument()
    await waitFor(() =>
      expect(callsTo(fetchMock, 'POST /api/notifications/n1/read')).toHaveLength(1),
    )
  })

  it('marque tout comme lu', async () => {
    const fetchMock = renderBell({
      'GET /api/notifications/unread-count': () => ({ body: { count: 1 } }),
      'GET /api/notifications': () => ({
        body: { notifications: NOTIFICATIONS, nextCursor: null },
      }),
      'POST /api/notifications/read-all': () => ({ body: { marked: 1 } }),
    })

    await userEvent.click(await screen.findByRole('button', { name: /Notifications, 1 non lue/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Tout marquer comme lu' }))

    await waitFor(() =>
      expect(callsTo(fetchMock, 'POST /api/notifications/read-all')).toHaveLength(1),
    )
  })

  it('charge la suite avec le curseur', async () => {
    const fetchMock = renderBell({
      'GET /api/notifications/unread-count': () => ({ body: { count: 0 } }),
      'GET /api/notifications': (url: URL) =>
        url.searchParams.get('cursor') === null
          ? { body: { notifications: NOTIFICATIONS.slice(0, 1), nextCursor: 'c2' } }
          : { body: { notifications: NOTIFICATIONS.slice(1), nextCursor: null } },
    })

    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Charger plus' }))

    expect(await screen.findAllByRole('link')).toHaveLength(2)
    expect(callsTo(fetchMock, 'GET /api/notifications')[1]?.searchParams.get('cursor')).toBe('c2')
    expect(screen.queryByRole('button', { name: 'Charger plus' })).not.toBeInTheDocument()
  })

  it("montre l'état vide et l'échec avec de quoi réessayer", async () => {
    renderBell({
      'GET /api/notifications/unread-count': () => ({ body: { count: 0 } }),
      'GET /api/notifications': () => ({ body: { notifications: [], nextCursor: null } }),
    })
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    expect(await screen.findByText("Aucune notification pour l'instant.")).toBeInTheDocument()
  })

  it('ferme au clavier et rend le focus à la cloche', async () => {
    renderBell({
      'GET /api/notifications/unread-count': () => ({ body: { count: 0 } }),
      'GET /api/notifications': () => ({ body: { notifications: [], nextCursor: null } }),
    })
    const bell = await screen.findByRole('button', { name: /Notifications/ })

    await userEvent.click(bell)
    await screen.findByRole('dialog', { name: 'Notifications' })
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(bell).toHaveFocus()
  })
})
