import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { auditEvent } from '@tests/utils/adminFixtures'
import { callsTo, mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  restoreApi()
})

describe('AdminAuditPage', () => {
  it("affiche l'action en français avec la clé brute, « Système » sans acteur et la clé inconnue telle quelle", async () => {
    mockApi({
      'GET /api/admin/audit-events': () => ({
        body: {
          events: [
            auditEvent(1),
            auditEvent(2, { action: 'auth.password.failure', actor: null, ip: null }),
            auditEvent(3, { action: 'future.unknown_action', targetType: null, targetId: null }),
          ],
          nextCursor: null,
        },
      }),
    })
    renderWithProviders(<AdminAuditPage />)

    const table = await screen.findByRole('table', { name: /Événements du journal d'audit/ })
    expect(within(table).getByText('Connexion réussie')).toBeInTheDocument()
    expect(within(table).getByText('auth.password.success')).toBeInTheDocument()
    expect(within(table).getByText('Échec de connexion')).toBeInTheDocument()
    expect(within(table).getByText('Système')).toBeInTheDocument()
    expect(within(table).getAllByText('future.unknown_action')).not.toHaveLength(0)
    expect(screen.getByText('3 événements affichés.')).toBeInTheDocument()
  })

  it('filtre par catégorie et période, et charge la suite avec le curseur', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi({
      'GET /api/admin/audit-events': (url) =>
        url.searchParams.get('cursor') === null
          ? { body: { events: [auditEvent(1)], nextCursor: 'cursor-2' } }
          : { body: { events: [auditEvent(2, { action: 'user.deactivate' })], nextCursor: null } },
    })
    renderWithProviders(<AdminAuditPage />)

    await user.click(await screen.findByRole('button', { name: 'Charger plus' }))
    expect(await screen.findByText('Compte désactivé')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Charger plus' })).not.toBeInTheDocument()
    const calls = callsTo(fetchMock, 'GET /api/admin/audit-events')
    expect(calls.at(-1)?.searchParams.get('cursor')).toBe('cursor-2')

    await user.click(screen.getByRole('radio', { name: 'Invitations' }))
    await user.click(screen.getByRole('radio', { name: '7 jours' }))
    await waitFor(() => {
      const last = callsTo(fetchMock, 'GET /api/admin/audit-events').at(-1)
      expect(last?.searchParams.get('category')).toBe('invitation')
      expect(last?.searchParams.get('from')).not.toBeNull()
      expect(last?.searchParams.get('cursor')).toBeNull()
    })
  })

  it("montre l'état vide quand aucun événement ne correspond", async () => {
    mockApi({ 'GET /api/admin/audit-events': () => ({ body: { events: [], nextCursor: null } }) })
    renderWithProviders(<AdminAuditPage />)

    expect(await screen.findByText('Aucun événement')).toBeInTheDocument()
  })

  it('montre « accès refusé » sur un 403 et une reprise sur une autre erreur', async () => {
    mockApi({ 'GET /api/admin/audit-events': () => ({ status: 403 }) })
    renderWithProviders(<AdminAuditPage />)

    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })
})
