import type { ReactElement, ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useSignOut } from '@/hooks/useSignOut'
import { rememberConsent, takeConsentReturn } from '@/utils/consentReturn.utils'
import { mockApi } from '@tests/utils/mockApi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useSignOut', () => {
  it('vide tout le cache : rien de ce que la personne lisait ne reste pour la suivante', async () => {
    mockApi({ 'POST /api/auth/logout': () => ({ status: 204 }) })
    const client = new QueryClient()
    client.setQueryData(['issues', 'p1', 'list', {}], { issues: [] })
    client.setQueryData(['notifications', 'unread-count'], 4)
    const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={client}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    )
    const { result } = renderHook(() => useSignOut(), { wrapper })

    await act(() => result.current())

    expect(client.getQueryCache().getAll()).toHaveLength(0)
  })

  it("oublie la demande d'assistant retenue : la personne suivante ne la reprend pas", async () => {
    mockApi({ 'POST /api/auth/logout': () => ({ status: 204 }) })
    rememberConsent('d'.repeat(43))
    const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    )
    const { result } = renderHook(() => useSignOut(), { wrapper })

    await act(() => result.current())

    expect(takeConsentReturn()).toBeNull()
  })
})
