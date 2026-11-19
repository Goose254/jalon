/** Réglages de la mise en page des documents que la personne garde d'une visite à l'autre */
export type DocsLayoutPrefs = {
  /** Largeur du panneau de navigation des documents, en pixels */
  sidebarWidth: number
  /** Détermine si le panneau de navigation est replié en liseré */
  sidebarCollapsed: boolean
  /** Détermine si le panneau latéral de la page (commentaires, liens...) est ouvert */
  panelOpen: boolean
  /** Détermine si le texte du document occupe toute la largeur de la colonne */
  fullWidth: boolean
}

/** État de la mise en page des documents : les réglages gardés et ce qui ne vaut que pour la session */
export type DocsLayoutState = DocsLayoutPrefs & {
  /** Compte dont les réglages sont chargés */
  userId: string
  /** Détermine si le mode concentration masque la navigation et la barre du haut */
  focus: boolean
  /** Détermine si le tiroir de navigation est ouvert (fenêtre étroite) */
  drawerOpen: boolean
  /** Charge les réglages gardés d'un compte */
  load: (userId: string) => void
  setSidebarWidth: (width: number) => void
  toggleSidebar: () => void
  setPanelOpen: (open: boolean) => void
  toggleFullWidth: () => void
  setFocus: (focus: boolean) => void
  setDrawerOpen: (open: boolean) => void
}
