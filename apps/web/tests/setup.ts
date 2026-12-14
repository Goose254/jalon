import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import { loadIntegrationsNamespace, loadSettingsNamespace, loadSpacesNamespace } from '@/i18n'

// Les essais simulent un navigateur réglé en français : la langue du navigateur ne départage qu'en dernier recours.
Object.defineProperty(window.navigator, 'languages', { configurable: true, value: ['fr-FR'] })

// Les textes des documents se chargent avec leurs écrans : les essais les attendent une fois pour tous.
await loadSpacesNamespace()
await loadIntegrationsNamespace()
await loadSettingsNamespace()

afterEach((): void => {
  cleanup()
  // Chaque test part d'un onglet neuf : une page retenue pour la reconnexion ne passe pas au suivant.
  window.sessionStorage.clear()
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

// La liste d'options de Mantine fait défiler l'option active dans la vue ; jsdom n'a pas scrollIntoView.
Element.prototype.scrollIntoView = (): void => {}
