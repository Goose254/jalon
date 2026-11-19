// -- Imports bibliothèques --
import { create, type StoreApi, type UseBoundStore } from 'zustand'

// -- Imports internes --
import type { DocsLayoutPrefs, DocsLayoutState } from '@/types/shell/docsLayout.types'

/** Largeur de départ, minimale et maximale du panneau de navigation des documents, en pixels. */
export const SIDEBAR_WIDTH_DEFAULT: number = 300
export const SIDEBAR_WIDTH_MIN: number = 220
export const SIDEBAR_WIDTH_MAX: number = 480

const FOCUS_KEY: string = 'jalon.docs.focus'
const prefsKey = (userId: string): string => `jalon.docs.layout.${userId}`

const DEFAULTS: DocsLayoutPrefs = {
  sidebarWidth: SIDEBAR_WIDTH_DEFAULT,
  sidebarCollapsed: false,
  panelOpen: false,
  fullWidth: false,
}

/** Ramène une largeur dans les bornes du panneau. */
export const clampSidebarWidth = (width: number): number =>
  Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(width)))

/** Lit les réglages gardés ; un stockage absent ou une valeur illisible redonnent ceux de départ. */
const readPrefs = (userId: string): DocsLayoutPrefs => {
  try {
    const raw: string | null = window.localStorage.getItem(prefsKey(userId))
    const parsed: Partial<DocsLayoutPrefs> =
      raw === null ? {} : (JSON.parse(raw) as Partial<DocsLayoutPrefs>)

    return {
      sidebarWidth:
        typeof parsed.sidebarWidth === 'number'
          ? clampSidebarWidth(parsed.sidebarWidth)
          : DEFAULTS.sidebarWidth,
      sidebarCollapsed: parsed.sidebarCollapsed === true,
      panelOpen: parsed.panelOpen === true,
      fullWidth: parsed.fullWidth === true,
    }
  } catch {
    return DEFAULTS
  }
}

const writePrefs = (state: DocsLayoutState): void => {
  const prefs: DocsLayoutPrefs = {
    sidebarWidth: state.sidebarWidth,
    sidebarCollapsed: state.sidebarCollapsed,
    panelOpen: state.panelOpen,
    fullWidth: state.fullWidth,
  }
  try {
    window.localStorage.setItem(prefsKey(state.userId), JSON.stringify(prefs))
  } catch {
    // Un stockage refusé ne gêne que la mémoire des préférences.
  }
}

const readFocus = (): boolean => {
  try {
    return window.sessionStorage.getItem(FOCUS_KEY) === '1'
  } catch {
    return false
  }
}

const writeFocus = (focus: boolean): void => {
  try {
    window.sessionStorage.setItem(FOCUS_KEY, focus ? '1' : '0')
  } catch {
    // Le mode concentration ne se souvient alors pas de la session.
  }
}

/**
 * Mise en page des documents : largeur et repli du panneau de navigation, panneau latéral, pleine largeur (gardés
 * par compte dans le stockage local), mode concentration (gardé pour la session) et tiroir (jamais gardé).
 */
export const useDocsLayoutStore: UseBoundStore<StoreApi<DocsLayoutState>> =
  create<DocsLayoutState>()((set: StoreApi<DocsLayoutState>['setState']): DocsLayoutState => {
    const update = (change: Partial<DocsLayoutState>): void =>
      set((current: DocsLayoutState): DocsLayoutState => {
        const next: DocsLayoutState = { ...current, ...change }
        writePrefs(next)

        return next
      })

    return {
      ...DEFAULTS,
      userId: '',
      focus: readFocus(),
      drawerOpen: false,
      load: (userId: string): void => set({ ...readPrefs(userId), userId }),
      setSidebarWidth: (width: number): void => update({ sidebarWidth: clampSidebarWidth(width) }),
      toggleSidebar: (): void =>
        set((current: DocsLayoutState): DocsLayoutState => {
          const next: DocsLayoutState = { ...current, sidebarCollapsed: !current.sidebarCollapsed }
          writePrefs(next)

          return next
        }),
      setPanelOpen: (open: boolean): void => update({ panelOpen: open }),
      toggleFullWidth: (): void =>
        set((current: DocsLayoutState): DocsLayoutState => {
          const next: DocsLayoutState = { ...current, fullWidth: !current.fullWidth }
          writePrefs(next)

          return next
        }),
      setFocus: (focus: boolean): void => {
        writeFocus(focus)
        set({ focus })
      },
      setDrawerOpen: (open: boolean): void => set({ drawerOpen: open }),
    }
  })
