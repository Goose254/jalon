import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { mockApi, restoreApi } from '@tests/utils/mockApi'

afterEach(restoreApi)

describe('useIssueMutations', () => {
  it('ne relit pas le ticket supprimé, mais recharge les listes du projet', async () => {
    const fetchMock = mockApi({ 'DELETE /api/projects/p1/issues/2': () => ({ status: 204 }) })
    const client = new QueryClient()
    client.setQueryData(ISSUE_KEYS.detail('p1', 2), { number: 2 })
    client.setQueryData([...ISSUE_KEYS.detail('p1', 2), 'transitions'], [])
    client.setQueryData(ISSUE_KEYS.detail('p1', 3), { number: 3 })
    const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useIssueMutations('p1', 2), { wrapper })

    await act(() => result.current.remove.mutateAsync())

    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true))
    expect(client.getQueryData(ISSUE_KEYS.detail('p1', 2))).toBeUndefined()
    expect(client.getQueryData([...ISSUE_KEYS.detail('p1', 2), 'transitions'])).toBeUndefined()
    expect(client.getQueryData(ISSUE_KEYS.detail('p1', 3))).toEqual({ number: 3 })
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(['/api/projects/p1/issues/2'])
  })
})
