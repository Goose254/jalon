/** Places d'un chargement : en ligne, une section, une page de l'application, l'écran entier, une longue attente */
export type LoadingVariant = 'inline' | 'section' | 'page' | 'screen' | 'long'

/** Propriétés d'un état de chargement */
export type LoadingStateProps = {
  /** Place du chargement, qui choisit le mouvement de la marque */
  variant: LoadingVariant
  /** Texte du chargement ; « Chargement en cours » par défaut. Lu seulement par les lecteurs d'écran pour une page */
  label?: string
}
