import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useServiceAccountMutations } from '@/hooks/integrations/useServiceAccounts'
import { INTEGRATION_KEYS } from '@/services/integrations/integrationKeys'
import { mockApi, restoreApi } from '@tests/utils/mockApi'

afterEach(restoreApi)

describe('useServiceAccountMutations', () => {
  it('ne relit pas le compte supprimé ni ses accords et ses jetons, mais garde les autres comptes', async () => {
    mockApi({ 'DELETE /api/admin/service-accounts/a1': () => ({ status: 204 }) })
    const client = new QueryClient()
    client.setQueryData(INTEGRATION_KEYS.account('a1'), { id: 'a1' })
    client.setQueryData(INTEGRATION_KEYS.grants('a1'), [])
    client.setQueryData(INTEGRATION_KEYS.tokens('a1'), [])
    client.setQueryData(INTEGRATION_KEYS.account('a2'), { id: 'a2' })
    const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useServiceAccountMutations(), { wrapper })

    await act(() => result.current.remove.mutateAsync({ id: 'a1', force: false }))

    expect(client.getQueryData(INTEGRATION_KEYS.account('a1'))).toBeUndefined()
    expect(client.getQueryData(INTEGRATION_KEYS.grants('a1'))).toBeUndefined()
    expect(client.getQueryData(INTEGRATION_KEYS.tokens('a1'))).toBeUndefined()
    expect(client.getQueryData(INTEGRATION_KEYS.account('a2'))).toEqual({ id: 'a2' })
  })
})
