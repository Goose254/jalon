import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useFontReady } from '@/hooks/useFontReady'

const FONT: string = '700 16px "Bricolage Grotesque Variable"'

const stubFonts = (check: boolean, load: Promise<unknown>): void => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { check: (): boolean => check, load: (): Promise<unknown> => load },
  })
}

describe('useFontReady', () => {
  afterEach(() => {
    Reflect.deleteProperty(document, 'fonts')
    vi.useRealTimers()
  })

  it("est prêt d'emblée sans l'interface des polices", () => {
    const { result } = renderHook(() => useFontReady(FONT, 'jalon'))

    expect(result.current).toBe(true)
  })

  it("est prêt d'emblée quand la police est déjà chargée", () => {
    stubFonts(true, new Promise(() => undefined))
    const { result } = renderHook(() => useFontReady(FONT, 'jalon'))

    expect(result.current).toBe(true)
  })

  it('attend le chargement de la police', async () => {
    let done: () => void = () => undefined
    stubFonts(false, new Promise<void>((resolve) => (done = resolve)))
    const { result } = renderHook(() => useFontReady(FONT, 'jalon'))

    expect(result.current).toBe(false)
    done()
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('se montre quand même si la police ne se charge pas', async () => {
    stubFonts(false, Promise.reject(new Error('police absente')))
    const { result } = renderHook(() => useFontReady(FONT, 'jalon'))

    await waitFor(() => expect(result.current).toBe(true))
  })
})
