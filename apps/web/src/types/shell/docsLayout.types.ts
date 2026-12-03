/** Réglages de la mise en page des documents que la personne garde d'une visite à l'autre */
export type DocsLayoutPrefs = {
  /** Largeur du panneau de navigation, la même sur tous les écrans, en pixels */
  sidebarWidth: number
  /** Détermine si le panneau de navigation est replié en liseré */
  sidebarCollapsed: boolean
  /** Détermine si le panneau latéral de la page (commentaires, liens...) est ouvert */
  panelOpen: boolean
  /** Détermine si le texte du document occupe toute la largeur de la colonne */
  fullWidth: boolean
  /** Onglet du panneau latéral ouvert en dernier */
  panelTab: string
}

/** Ce que le mode concentration restitue à sa sortie */
export type DocsFocusSnapshot = Pick<
  DocsLayoutPrefs,
  'panelOpen' | 'fullWidth' | 'sidebarCollapsed'
>

/** État de la mise en page des documents : les réglages gardés et ce qui ne vaut que pour la session */
export type DocsLayoutState = DocsLayoutPrefs & {
  /** Compte dont les réglages sont chargés */
  userId: string
  /** Détermine si le mode concentration masque la navigation et la barre du haut */
  focus: boolean
  /** Réglages d'avant l'entrée en mode concentration, restitués à la sortie ; nul hors du mode */
  focusSnapshot: DocsFocusSnapshot | null
  /** Détermine si le tiroir de navigation est ouvert (fenêtre étroite) */
  drawerOpen: boolean
  /** Charge les réglages gardés d'un compte */
  load: (userId: string) => void
  setSidebarWidth: (width: number) => void
  toggleSidebar: () => void
  setPanelOpen: (open: boolean) => void
  /** Ouvre le panneau latéral sur un onglet */
  openPanel: (tab: string) => void
  setPanelTab: (tab: string) => void
  toggleFullWidth: () => void
  /** Entre dans le mode concentration (garde les réglages en cours) ou en sort (les restitue) */
  setFocus: (focus: boolean) => void
  setDrawerOpen: (open: boolean) => void
}
