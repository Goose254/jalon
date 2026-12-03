import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useRowSelection } from '@/hooks/useRowSelection'

const IDS: string[] = ['a', 'b', 'c', 'd', 'e']

describe('useRowSelection', () => {
  it('coche et décoche une ligne à la fois', () => {
    const { result } = renderHook(() => useRowSelection(IDS))

    act(() => result.current.toggle('b', false))
    act(() => result.current.toggle('d', false))
    expect([...result.current.selected].sort()).toEqual(['b', 'd'])
    expect(result.current.count).toBe(2)

    act(() => result.current.toggle('b', false))
    expect([...result.current.selected]).toEqual(['d'])
  })

  it('coche la plage depuis la dernière ligne touchée avec Maj, et la décoche de même', () => {
    const { result } = renderHook(() => useRowSelection(IDS))

    act(() => result.current.toggle('b', false))
    act(() => result.current.toggle('e', true))
    expect([...result.current.selected].sort()).toEqual(['b', 'c', 'd', 'e'])

    act(() => result.current.toggle('c', true))
    expect([...result.current.selected].sort()).toEqual(['b'])
  })

  it('coche toute la page, puis la décoche quand elle l est entièrement', () => {
    const { result } = renderHook(() => useRowSelection(IDS))

    act(() => result.current.togglePage())
    expect(result.current.allOnPage).toBe(true)
    expect(result.current.count).toBe(5)

    act(() => result.current.togglePage())
    expect(result.current.count).toBe(0)
  })

  it('vide la sélection, et ne garde que les lignes encore affichées', () => {
    const { result, rerender } = renderHook(({ ids }) => useRowSelection(ids), {
      initialProps: { ids: IDS },
    })
    act(() => result.current.togglePage())

    rerender({ ids: ['a', 'b'] })
    expect(result.current.count).toBe(2)

    act(() => result.current.clear())
    expect(result.current.count).toBe(0)
  })
})
