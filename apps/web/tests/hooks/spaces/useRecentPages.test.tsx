import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { RECENTS_MAX, recordRecentPage, useRecentPages } from '@/hooks/spaces/useRecentPages'
import { callsTo, mockApi } from '@tests/utils/mockApi'

const createWrapper = (): (({ children }: { children: ReactNode }) => ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  const Wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  return Wrapper
}

const item = (id: string): object => ({
  kind: 'page',
  id,
  title: `Page ${id}`,
  spaceId: 's',
  spaceKey: 'W',
})

describe('recordRecentPage', () => {
  beforeEach((): void => {
    window.localStorage.clear()
  })

  it('range la page en tête, sans doublon, et garde huit pages au plus', () => {
    for (let index = 0; index < 12; index += 1) {
      recordRecentPage('u1', `p${index}`)
    }
    recordRecentPage('u1', 'p5')
    const ids = JSON.parse(window.localStorage.getItem('jalon.docs.recent.u1') ?? '[]') as string[]

    expect(ids).toHaveLength(RECENTS_MAX)
    expect(ids[0]).toBe('p5')
    expect(new Set(ids).size).toBe(RECENTS_MAX)
  })

  it('ne garde que des identifiants, jamais un titre', () => {
    recordRecentPage('u1', 'p1')

    expect(window.localStorage.getItem('jalon.docs.recent.u1')).toBe('["p1"]')
  })
})

describe('useRecentPages', () => {
  beforeEach((): void => {
    window.localStorage.clear()
  })

  it("résout les titres par le serveur et n'affiche pas ce qu'il ne rend pas", async () => {
    window.localStorage.setItem('jalon.docs.recent.anonymous', '["p1","hidden","p2"]')
    const fetchMock = mockApi({
      'POST /api/references/resolve': () => ({ body: { resolved: [item('p2'), item('p1')] } }),
    })
    const { result } = renderHook(() => useRecentPages(), { wrapper: createWrapper() })

    await waitFor((): void => expect(result.current).toHaveLength(2))

    expect(result.current.map((entry) => entry.id)).toEqual(['p1', 'p2'])
    expect(callsTo(fetchMock, 'POST /api/references/resolve')).toHaveLength(1)
  })

  it('suit une page ouverte pendant que la liste est affichée', async () => {
    mockApi({
      'POST /api/references/resolve': (_url, body) => ({
        body: { resolved: ((body as { ids: string[] }).ids ?? []).map(item) },
      }),
    })
    const { result } = renderHook(() => useRecentPages(), { wrapper: createWrapper() })

    act((): void => recordRecentPage('anonymous', 'p9'))

    await waitFor((): void => expect(result.current.map((entry) => entry.id)).toEqual(['p9']))
  })
})
