import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import '@/i18n'

afterEach((): void => {
  cleanup()
})

// Mantine lit matchMedia et ResizeObserver, absents de jsdom.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (
    query: string,
  ): Pick<
    MediaQueryList,
    'matches' | 'media' | 'onchange' | 'addEventListener' | 'removeEventListener' | 'dispatchEvent'
  > => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
})

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// Reposé avant chaque test : un test qui appelle `vi.unstubAllGlobals()` ne doit pas priver les suivants de l'observateur.
beforeEach((): void => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
})
