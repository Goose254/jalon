import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type {
  CollabConnection,
  CollabHandlers,
} from '@/components/ui/organisms/types/pageEditor.types'
import { usePageCollab } from '@/hooks/spaces/usePageCollab'

const captured: { handlers: CollabHandlers | null } = { handlers: null }

vi.mock('@/components/ui/organisms/editor/page/collab/collab.connection', () => ({
  openCollab: (_pageId: string, handlers: CollabHandlers): Promise<CollabConnection> => {
    captured.handlers = handlers

    return Promise.resolve({
      session: { ydoc: {}, provider: { awareness: null } },
      reconnect: (): void => undefined,
      disconnect: (): void => undefined,
      destroy: (): void => undefined,
    } as unknown as CollabConnection)
  },
}))
vi.mock('@/services/spaces/pages.service', () => ({ fetchPage: vi.fn() }))

describe('usePageCollab : signal de reprise de version', () => {
  it('compte chaque signal du serveur, pour que les éditeurs ouverts vident leur historique', async () => {
    const { result } = renderHook(() => usePageCollab('page-1'))
    await waitFor(() => expect(captured.handlers).not.toBeNull())
    expect(result.current.restored).toBe(0)

    act(() => captured.handlers?.onRestored())
    act(() => captured.handlers?.onRestored())

    expect(result.current.restored).toBe(2)
  })
})
