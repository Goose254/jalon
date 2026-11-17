import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useFieldMutation } from '@/hooks/fields/useFieldMutation'
import { useWorkflowMutation } from '@/hooks/workflow/useWorkflowMutation'
import { FIELD_KEYS } from '@/services/fields/fieldKeys'
import { DEFINITION_KEYS, ISSUE_KEYS } from '@/services/issues/issueKeys'
import { WORKFLOW_KEYS } from '@/services/workflow/workflowKeys'

const setup = (): {
  client: QueryClient
  wrapper: (props: { children: ReactNode }) => ReactElement
} => {
  const client = new QueryClient()
  for (const key of [
    DEFINITION_KEYS.workflow('p1'),
    DEFINITION_KEYS.fields('p1'),
    WORKFLOW_KEYS.root('p1'),
    FIELD_KEYS.root('p1'),
    ISSUE_KEYS.list('p1', {}),
  ]) {
    client.setQueryData(key, {})
  }

  return {
    client,
    wrapper: ({ children }: { children: ReactNode }): ReactElement => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  }
}

const stale = (client: QueryClient, key: readonly unknown[]): boolean | undefined =>
  client.getQueryState(key)?.isInvalidated

describe('clés de définitions', () => {
  it('un changement de workflow recharge aussi les définitions des écrans de tickets et les tickets', async () => {
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useWorkflowMutation('p1', async () => 'ok'), { wrapper })

    await act(() => result.current.mutateAsync())

    await waitFor(() => expect(stale(client, DEFINITION_KEYS.workflow('p1'))).toBe(true))
    expect(stale(client, DEFINITION_KEYS.fields('p1'))).toBe(true)
    expect(stale(client, WORKFLOW_KEYS.root('p1'))).toBe(true)
    expect(stale(client, ISSUE_KEYS.list('p1', {}))).toBe(true)
  })

  it('un changement de champ recharge les définitions des écrans de tickets, pas le workflow', async () => {
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useFieldMutation('p1', async () => 'ok'), { wrapper })

    await act(() => result.current.mutateAsync())

    await waitFor(() => expect(stale(client, DEFINITION_KEYS.fields('p1'))).toBe(true))
    expect(stale(client, FIELD_KEYS.root('p1'))).toBe(true)
    expect(stale(client, DEFINITION_KEYS.workflow('p1'))).toBe(false)
  })
})
