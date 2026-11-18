import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  TREE_WIDTH_DEFAULT,
  TREE_WIDTH_MAX,
  TREE_WIDTH_MIN,
  useTreePaneState,
} from '@/pages/spaces/tree/useTreePaneState'
import { useAuthStore } from '@/store/useAuthStore'

afterEach((): void => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('useTreePaneState', () => {
  it("part de l'état par défaut, déplié", () => {
    const { result } = renderHook(() => useTreePaneState())

    expect(result.current.collapsed).toBe(false)
    expect(result.current.width).toBe(TREE_WIDTH_DEFAULT)
  })

  it('garde le repli et la largeur par personne, bornée', () => {
    useAuthStore.setState({
      user: {
        id: 'u1',
        email: 'a@example.com',
        displayName: 'A',
        isInstanceAdmin: false,
        instancePermissions: [],
      },
    })
    const first = renderHook(() => useTreePaneState())
    act(() => {
      first.result.current.setWidth(10_000)
      first.result.current.toggle()
    })

    expect(first.result.current.width).toBe(TREE_WIDTH_MAX)
    const again = renderHook(() => useTreePaneState())
    expect(again.result.current.width).toBe(TREE_WIDTH_MAX)
    expect(again.result.current.collapsed).toBe(true)
    act(() => again.result.current.setWidth(1))
    expect(again.result.current.width).toBe(TREE_WIDTH_MIN)
    useAuthStore.setState({ user: null })
  })

  it('survit à un stockage refusé ou illisible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refusé')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refusé')
    })
    const { result } = renderHook(() => useTreePaneState())

    expect(result.current.width).toBe(TREE_WIDTH_DEFAULT)
    expect(() => act(() => result.current.toggle())).not.toThrow()
    expect(result.current.collapsed).toBe(true)
  })

  it('ignore une valeur gardée qui ne se lit pas', () => {
    window.localStorage.setItem('jalon.spaces.tree.anonymous', '{pas du json')
    const { result } = renderHook(() => useTreePaneState())

    expect(result.current.width).toBe(TREE_WIDTH_DEFAULT)
  })
})
