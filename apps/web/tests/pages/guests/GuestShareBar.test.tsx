import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { GuestShareBar } from '@/pages/guests/GuestShareBar'
import { mockApi, restoreApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const PATH = 'GET /api/projects/p1/issues/12/guest-shares'

describe('bandeau des partages avec les invités', () => {
  afterEach(() => restoreApi())

  it('ne montre rien sans partage ni droit', async () => {
    const fetchMock = mockApi({
      [PATH]: () => ({ body: { liveCount: 0, canManage: false, shares: [], candidates: [] } }),
    })
    renderWithProviders(<GuestShareBar target={{ kind: 'ticket', projectId: 'p1', number: 12 }} />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(screen.queryByText(/Visible par/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('annonce le nombre de partages à tout lecteur, sans le bouton de gestion', async () => {
    mockApi({
      [PATH]: () => ({ body: { liveCount: 2, canManage: false, shares: [], candidates: [] } }),
    })
    renderWithProviders(<GuestShareBar target={{ kind: 'ticket', projectId: 'p1', number: 12 }} />)

    expect(await screen.findByText('Visible par 2 invités')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Partager avec un invité' }),
    ).not.toBeInTheDocument()
  })

  it('ouvre « Partagé avec » pour qui gère les invités', async () => {
    mockApi({
      [PATH]: () => ({
        body: {
          liveCount: 1,
          canManage: true,
          shares: [
            {
              id: 's1',
              guestId: 'g1',
              guestName: 'Claire Externe',
              level: 'comment',
              expiresAt: null,
              createdAt: '2026-12-01T10:00:00.000Z',
              live: true,
            },
          ],
          candidates: [{ id: 'g2', displayName: 'Bruno Dehors' }],
        },
      }),
    })
    renderWithProviders(<GuestShareBar target={{ kind: 'ticket', projectId: 'p1', number: 12 }} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Partager avec un invité' }))
    expect(await screen.findByText('Claire Externe')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Bruno Dehors' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retirer' })).toBeInTheDocument()
  })
})
