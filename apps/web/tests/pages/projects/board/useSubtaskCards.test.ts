import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { useSubtaskCards } from '@/pages/projects/board/useSubtaskCards'
import { useAuthStore } from '@/store/useAuthStore'

const user = (id: string) =>
  ({
    id,
    email: `${id}@example.com`,
    displayName: id,
    isInstanceAdmin: false,
    instancePermissions: [],
  }) as never

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  useAuthStore.setState({ user: null })
})

describe('useSubtaskCards', () => {
  it('garde le choix par personne dans le navigateur', () => {
    useAuthStore.setState({ user: user('u1') })
    const first = renderHook(() => useSubtaskCards())
    expect(first.result.current.on).toBe(false)

    act(() => first.result.current.set(true))
    expect(window.localStorage.getItem('jalon.board.subtaskCards.u1')).toBe('true')

    const again = renderHook(() => useSubtaskCards())
    expect(again.result.current.on).toBe(true)

    useAuthStore.setState({ user: user('u2') })
    expect(renderHook(() => useSubtaskCards()).result.current.on).toBe(false)
  })

  it('fonctionne sans stockage : le choix dure le temps de la page', () => {
    useAuthStore.setState({ user: user('u1') })
    const original = Storage.prototype.getItem
    Storage.prototype.getItem = (): never => {
      throw new Error('bloqué')
    }
    try {
      const { result } = renderHook(() => useSubtaskCards())
      expect(result.current.on).toBe(false)
      act(() => result.current.set(true))
      expect(result.current.on).toBe(true)
    } finally {
      Storage.prototype.getItem = original
    }
  })
})
