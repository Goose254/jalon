import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  clampSidebarWidth,
  useDocsLayoutStore,
} from '@/store/useDocsLayoutStore'

const reset = (userId: string): void => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  useDocsLayoutStore.setState({ focus: false, drawerOpen: false })
  useDocsLayoutStore.getState().load(userId)
}

describe('useDocsLayoutStore', () => {
  beforeEach((): void => {
    vi.restoreAllMocks()
    reset('u1')
  })

  it('ramène la largeur du panneau dans ses bornes', () => {
    expect(clampSidebarWidth(10)).toBe(SIDEBAR_WIDTH_MIN)
    expect(clampSidebarWidth(5000)).toBe(SIDEBAR_WIDTH_MAX)
    expect(clampSidebarWidth(321.6)).toBe(322)
  })

  it('démarre avec les réglages de départ', () => {
    const state = useDocsLayoutStore.getState()

    expect(state.sidebarWidth).toBe(SIDEBAR_WIDTH_DEFAULT)
    expect(state.sidebarCollapsed).toBe(false)
    expect(state.panelOpen).toBe(false)
    expect(state.fullWidth).toBe(false)
  })

  it('garde la largeur, le repli, le panneau et la pleine largeur par compte', () => {
    const store = useDocsLayoutStore.getState()
    store.setSidebarWidth(400)
    store.toggleSidebar()
    store.setPanelOpen(true)
    store.toggleFullWidth()

    useDocsLayoutStore.getState().load('u2')
    expect(useDocsLayoutStore.getState().sidebarWidth).toBe(SIDEBAR_WIDTH_DEFAULT)

    useDocsLayoutStore.getState().load('u1')
    expect(useDocsLayoutStore.getState()).toMatchObject({
      sidebarWidth: 400,
      sidebarCollapsed: true,
      panelOpen: true,
      fullWidth: true,
    })
  })

  it('borne la largeur lue dans le stockage', () => {
    window.localStorage.setItem('jalon.docs.layout.u3', JSON.stringify({ sidebarWidth: 9999 }))
    useDocsLayoutStore.getState().load('u3')

    expect(useDocsLayoutStore.getState().sidebarWidth).toBe(SIDEBAR_WIDTH_MAX)
  })

  it('garde le mode concentration pour la session seulement', () => {
    useDocsLayoutStore.getState().setFocus(true)

    expect(window.sessionStorage.getItem('jalon.docs.focus')).toBe('1')
    expect(window.localStorage.getItem('jalon.docs.layout.u1')).toBeNull()
    useDocsLayoutStore.getState().setFocus(false)
    expect(window.sessionStorage.getItem('jalon.docs.focus')).toBe('0')
  })

  it("ne garde pas l'ouverture du tiroir", () => {
    useDocsLayoutStore.getState().setDrawerOpen(true)
    useDocsLayoutStore.getState().setSidebarWidth(310)

    expect(window.localStorage.getItem('jalon.docs.layout.u1') ?? '').not.toContain('drawer')
  })

  it('reste utilisable quand le stockage refuse ou contient du texte illisible', () => {
    window.localStorage.setItem('jalon.docs.layout.u4', '{pas du json')
    expect(() => useDocsLayoutStore.getState().load('u4')).not.toThrow()
    expect(useDocsLayoutStore.getState().sidebarWidth).toBe(SIDEBAR_WIDTH_DEFAULT)

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation((): void => {
      throw new Error('refusé')
    })
    expect(() => useDocsLayoutStore.getState().setSidebarWidth(350)).not.toThrow()
    expect(useDocsLayoutStore.getState().sidebarWidth).toBe(350)
    expect(() => useDocsLayoutStore.getState().setFocus(true)).not.toThrow()
  })
})
