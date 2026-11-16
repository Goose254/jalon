import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFirstReveal } from '@/hooks/useFirstReveal'
import { FIRST_REVEAL_MS } from '@/theme/motion'

afterEach(() => {
  vi.useRealTimers()
})

describe('useFirstReveal', () => {
  it("reste actif le temps du premier affichage puis s'éteint", () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useFirstReveal(true))

    expect(result.current).toBe(true)

    act(() => {
      vi.advanceTimersByTime(FIRST_REVEAL_MS + 1)
    })

    expect(result.current).toBe(false)
  })

  it('ne se rallume pas quand le rendu change', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(() => useFirstReveal(true))

    act(() => {
      vi.advanceTimersByTime(FIRST_REVEAL_MS + 1)
    })
    rerender()

    expect(result.current).toBe(false)
  })

  it("reste éteint quand il n'est pas demandé", () => {
    const { result } = renderHook(() => useFirstReveal(false))

    expect(result.current).toBe(false)
  })
})
