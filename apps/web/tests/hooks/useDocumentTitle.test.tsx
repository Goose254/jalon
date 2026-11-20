import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { mockApi } from '@tests/utils/mockApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
)

describe('useDocumentTitle', () => {
  it("pose le titre de la page suivi du nom de l'application", () => {
    mockApi({})
    renderHook(() => useDocumentTitle('Tickets - Refonte du portail'), { wrapper })

    expect(document.title).toBe('Tickets - Refonte du portail - Jalon')
  })

  it("se réduit au nom de l'application sans titre", () => {
    mockApi({})
    renderHook(() => useDocumentTitle(''), { wrapper })

    expect(document.title).toBe('Jalon')
  })

  it("reprend le nom de l'instance dès qu'il est connu, sans rechargement", async () => {
    mockApi({
      'GET /api/instance': () => ({
        body: { configured: true, name: 'Atelier', timezone: 'Europe/Paris', dateFormat: 'long' },
      }),
    })
    renderHook(() => useDocumentTitle('Projets'), { wrapper })

    await waitFor(() => expect(document.title).toBe('Projets - Atelier'))
  })
})
