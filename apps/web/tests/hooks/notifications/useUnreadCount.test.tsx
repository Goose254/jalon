import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useUnreadCount, UNREAD_POLL_MS } from '@/hooks/notifications/useNotificationQueries'
import { callsTo, mockApi } from '@tests/utils/mockApi'

const setVisibility = (state: 'visible' | 'hidden'): void => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setVisibility('visible')
})

const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
)

describe('useUnreadCount', () => {
  it("relit chaque minute tant que l'onglet est visible, jamais caché", async () => {
    const fetchMock = mockApi({
      'GET /api/notifications/unread-count': () => ({ body: { count: 3 } }),
    })
    const { result } = renderHook(() => useUnreadCount(), { wrapper })

    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(result.current.data).toBe(3)
    expect(callsTo(fetchMock, 'GET /api/notifications/unread-count')).toHaveLength(1)

    await act(() => vi.advanceTimersByTimeAsync(UNREAD_POLL_MS))
    expect(callsTo(fetchMock, 'GET /api/notifications/unread-count')).toHaveLength(2)

    setVisibility('hidden')
    await act(() => vi.advanceTimersByTimeAsync(UNREAD_POLL_MS * 3))
    expect(callsTo(fetchMock, 'GET /api/notifications/unread-count')).toHaveLength(2)

    setVisibility('visible')
    await act(() => vi.advanceTimersByTimeAsync(UNREAD_POLL_MS))
    expect(callsTo(fetchMock, 'GET /api/notifications/unread-count').length).toBeGreaterThanOrEqual(
      3,
    )
  })
})
