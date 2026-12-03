import { beforeEach, describe, expect, it } from 'vitest'

import { useDisplayStore } from '@/store/useDisplayStore'
import { DISPLAY_STORAGE_KEY } from '@/theme/display'

const root = (): CSSStyleDeclaration => document.documentElement.style

describe('useDisplayStore', () => {
  beforeEach((): void => {
    window.localStorage.clear()
    useDisplayStore.setState({ fontScale: 'normal', density: 'normal', shortcutsEnabled: true })
  })

  it('applique un changement à la racine aussitôt et le garde sur le navigateur', () => {
    useDisplayStore.getState().setFontScale('large')
    useDisplayStore.getState().setDensity('airy')

    expect(root().getPropertyValue('--jl-text-scale')).toBe('1.1')
    expect(root().getPropertyValue('--jl-space-scale')).toBe('1.25')
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_STORAGE_KEY) ?? '{}')).toMatchObject({
      fontScale: 'large',
      density: 'airy',
    })
  })

  it("reprend les valeurs du compte, et laisse le choix local quand le compte n'en a pas", () => {
    useDisplayStore.getState().setFontScale('small')

    useDisplayStore
      .getState()
      .hydrate({ fontScale: null, density: 'compact', shortcutsEnabled: null })
    expect(useDisplayStore.getState()).toMatchObject({
      fontScale: 'small',
      density: 'compact',
      shortcutsEnabled: true,
    })

    useDisplayStore
      .getState()
      .hydrate({ fontScale: 'xlarge', density: null, shortcutsEnabled: false })
    expect(useDisplayStore.getState()).toMatchObject({
      fontScale: 'xlarge',
      density: 'compact',
      shortcutsEnabled: false,
    })
    expect(root().getPropertyValue('--jl-text-scale')).toBe('1.25')
    expect(window.localStorage.getItem('jalon.shortcuts')).toBe('off')
  })
})
