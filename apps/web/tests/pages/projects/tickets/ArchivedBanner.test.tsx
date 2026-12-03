import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ArchivedBanner } from '@/pages/projects/tickets/view/ArchivedBanner'
import type { TicketContext } from '@/pages/projects/tickets/view/view.types'
import { issue } from '@tests/e2e/support/ticketsData'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

afterEach(() => {
  vi.unstubAllGlobals()
})

const context = (restore: boolean): TicketContext =>
  ({
    project: { id: 'p1', key: 'ALP' },
    issue: issue('p1', 'ALP-4', 4, 'Terminé de longue date', {
      status: { id: 's', name: 'Terminé', category: 'done' },
      archivedAt: '2026-11-20T10:00:00.000Z',
      version: 3,
    }),
    access: { restore },
    editing: { fail: vi.fn() },
  }) as unknown as TicketContext

describe('ArchivedBanner', () => {
  it('dit que le ticket est archivé et en lecture seule, avec son statut de retour', () => {
    renderWithProviders(<ArchivedBanner context={context(false)} />)

    expect(screen.getByText('Ticket archivé.')).toBeInTheDocument()
    expect(screen.getByText(/il est en lecture seule/)).toHaveTextContent('« Terminé »')
    expect(screen.queryByRole('button', { name: 'Désarchiver' })).toBeNull()
  })

  it("restaure d'un clic, à partir de la version lue", async () => {
    const fetchMock = mockApi({
      'POST /api/projects/p1/issues/4/restore': () => ({ status: 500 }),
    })
    renderWithProviders(<ArchivedBanner context={context(true)} />)

    await userEvent.click(screen.getByRole('button', { name: 'Désarchiver' }))

    expect(callsTo(fetchMock, 'POST /api/projects/p1/issues/4/restore')).toHaveLength(1)
    const [call] = (fetchMock.mock.calls as [string, RequestInit][]).filter(([url]) =>
      url.endsWith('/issues/4/restore'),
    )
    expect(JSON.parse(call?.[1].body as string)).toEqual({ version: 3 })
  })
})
