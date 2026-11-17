/** Propriétés de la barre du haut */
export type TopbarProps = {
  /** Libellés du fil d'Ariane */
  crumbs: readonly string[]
  /** Nom de la personne connectée */
  userName: string
  /** Adresse e-mail de la personne connectée */
  userEmail: string
  /** Appelé au clic sur « Se déconnecter » */
  onSignOut: () => void
}
