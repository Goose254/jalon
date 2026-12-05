// -- Imports bibliothèques --
import { create, type StoreApi, type UseBoundStore } from 'zustand'

// -- Imports internes --
import { DRAWER_QUERY } from '@/theme/breakpoints'
import { SIZES } from '@/theme/themeTokens'
import type {
  DocsFocusSnapshot,
  DocsLayoutPrefs,
  DocsLayoutState,
} from '@/types/shell/docsLayout.types'

/** Largeur de départ, minimale et maximale du panneau de navigation, en pixels : celle du thème au départ. */
export const SIDEBAR_WIDTH_DEFAULT: number = SIZES['nav-w'] ?? 248
export const SIDEBAR_WIDTH_MIN: number = 220
export const SIDEBAR_WIDTH_MAX: number = 480

const FOCUS_KEY: string = 'jalon.docs.focus'

/** Onglet du panneau latéral à l'ouverture. */
export const PANEL_TAB_DEFAULT: string = 'comments'
const prefsKey = (userId: string): string => `jalon.docs.layout.${userId}`

const DEFAULTS: DocsLayoutPrefs = {
  sidebarWidth: SIDEBAR_WIDTH_DEFAULT,
  sidebarCollapsed: false,
  panelOpen: false,
  fullWidth: false,
  panelTab: PANEL_TAB_DEFAULT,
}

/** Ramène une largeur dans les bornes du panneau. */
export const clampSidebarWidth = (width: number): number =>
  Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(width)))

/**
 * Vrai sur un écran où le panneau de détails s'ouvre en feuille par-dessus la page : il n'y est jamais rouvert tout
 * seul au chargement, seulement à la demande.
 */
const sheetScreen = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia(DRAWER_QUERY).matches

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
      panelOpen: parsed.panelOpen === true && !sheetScreen(),
      fullWidth: parsed.fullWidth === true,
      panelTab: typeof parsed.panelTab === 'string' ? parsed.panelTab : DEFAULTS.panelTab,
    }
  } catch {
    return DEFAULTS
  }
}

/** Réglages à garder : en mode concentration, ceux d'avant l'entrée, pour qu'un navigateur fermé ne les perde pas. */
const writePrefs = (state: DocsLayoutState): void => {
  const shown: DocsFocusSnapshot = state.focusSnapshot ?? state
  const prefs: DocsLayoutPrefs = {
    sidebarWidth: state.sidebarWidth,
    sidebarCollapsed: shown.sidebarCollapsed,
    panelOpen: shown.panelOpen,
    fullWidth: shown.fullWidth,
    panelTab: state.panelTab,
  }
  try {
    window.localStorage.setItem(prefsKey(state.userId), JSON.stringify(prefs))
  } catch {
    // Un stockage refusé ne gêne que la mémoire des préférences.
  }
}

const readFocus = (): DocsFocusSnapshot | null => {
  try {
    const raw: string | null = window.sessionStorage.getItem(FOCUS_KEY)
    if (raw === null || raw === '0') {
      return null
    }
    const parsed: Partial<DocsFocusSnapshot> = raw === '1' ? {} : JSON.parse(raw)

    return {
      panelOpen: parsed.panelOpen === true,
      fullWidth: parsed.fullWidth === true,
      sidebarCollapsed: parsed.sidebarCollapsed === true,
    }
  } catch {
    return null
  }
}

const writeFocus = (snapshot: DocsFocusSnapshot | null): void => {
  try {
    window.sessionStorage.setItem(FOCUS_KEY, snapshot === null ? '0' : JSON.stringify(snapshot))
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
    const initialFocus: DocsFocusSnapshot | null = readFocus()

    return {
      ...DEFAULTS,
      userId: '',
      focus: initialFocus !== null,
      focusSnapshot: initialFocus,
      drawerOpen: false,
      load: (userId: string): void =>
        set((current: DocsLayoutState): Partial<DocsLayoutState> => ({
          ...readPrefs(userId),
          userId,
          ...(current.focusSnapshot === null ? {} : { panelOpen: false }),
        })),
      setSidebarWidth: (width: number): void => update({ sidebarWidth: clampSidebarWidth(width) }),
      toggleSidebar: (): void =>
        update({ sidebarCollapsed: !useDocsLayoutStore.getState().sidebarCollapsed }),
      setPanelOpen: (open: boolean): void => update({ panelOpen: open }),
      openPanel: (tab: string): void => update({ panelOpen: true, panelTab: tab }),
      setPanelTab: (tab: string): void => update({ panelTab: tab }),
      toggleFullWidth: (): void => update({ fullWidth: !useDocsLayoutStore.getState().fullWidth }),
      setFocus: (focus: boolean): void => {
        const current: DocsLayoutState = useDocsLayoutStore.getState()
        if (focus === current.focus) {
          return
        }
        if (focus) {
          // Le mode concentration ne montre que le document : le panneau se ferme, le reste est gardé pour la sortie.
          const snapshot: DocsFocusSnapshot = {
            panelOpen: current.panelOpen,
            fullWidth: current.fullWidth,
            sidebarCollapsed: current.sidebarCollapsed,
          }
          writeFocus(snapshot)
          set({ focus: true, focusSnapshot: snapshot, panelOpen: false })

          return
        }
        const saved: DocsFocusSnapshot | null = current.focusSnapshot
        writeFocus(null)
        update({ focus: false, focusSnapshot: null, ...(saved ?? {}) })
      },
      setDrawerOpen: (open: boolean): void => set({ drawerOpen: open }),
    }
  })
