import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OlderDone } from '@/pages/projects/board/OlderDone'
import { callsTo, mockApi } from '@tests/utils/mockApi'
import { column } from '@tests/utils/planningFixtures'
import { renderWithProviders } from '@tests/utils/renderWithProviders'

const DONE = { ...column('s-done', []), older: 12 }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OlderDone', () => {
  it('compte les tickets repliés et ouvre la liste filtrée sur eux', () => {
    renderWithProviders(
      <OlderDone
        projectId="p1"
        column={DONE}
        windowDays={14}
        doneBefore="2026-11-19"
        canArchive={false}
      />,
    )

    expect(screen.getByText(/12 tickets plus anciens/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir dans la liste' })).toHaveAttribute(
      'href',
      '/projets/p1/tickets?status=s-done&doneBefore=2026-11-19',
    )
    expect(screen.queryByRole('button', { name: 'Archiver les tickets terminés' })).toBeNull()
  })

  it('archive après une confirmation qui dit le compte et la fenêtre', async () => {
    const fetchMock = mockApi({
      'POST /api/projects/p1/issues/bulk/archive-done': () => ({ body: { archived: 12 } }),
    })
    renderWithProviders(
      <OlderDone
        projectId="p1"
        column={DONE}
        windowDays={14}
        doneBefore="2026-11-19"
        canArchive
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Archiver les tickets terminés' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'Ces 12 tickets terminés depuis plus de 14 jours seront archivés',
    )
    expect(callsTo(fetchMock, 'POST /api/projects/p1/issues/bulk/archive-done')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Archiver les 12 tickets' }))

    const [call] = (fetchMock.mock.calls as [string, RequestInit][]).filter(
      ([url, init]) => init.method === 'POST' && url.endsWith('/issues/bulk/archive-done'),
    )
    expect(JSON.parse(call?.[1].body as string)).toEqual({ statusId: 's-done', days: 14 })
  })
})
