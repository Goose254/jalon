// -- Imports bibliothèques --
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// -- Imports internes --
import { useNavMotion } from '@/components/ui/organisms/layouts/shell/useNavMotion'
import { NAV_MOVE_MS } from '@/theme/motion'

describe('useNavMotion', (): void => {
  beforeEach((): void => {
    vi.useFakeTimers()
  })

  afterEach((): void => {
    vi.useRealTimers()
  })

  it('reste faux au premier rendu', (): void => {
    const { result } = renderHook((): boolean => useNavMotion(true))

    expect(result.current).toBe(false)
  })

  it('devient vrai quand le repli change, puis retombe', (): void => {
    const { result, rerender } = renderHook(
      ({ collapsed }: { collapsed: boolean }): boolean => useNavMotion(collapsed),
      { initialProps: { collapsed: false } },
    )
    rerender({ collapsed: true })
    expect(result.current).toBe(true)

    act((): void => {
      vi.advanceTimersByTime(NAV_MOVE_MS)
    })
    expect(result.current).toBe(false)
  })
})
