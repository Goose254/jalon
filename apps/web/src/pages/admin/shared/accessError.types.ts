/** Propriétés du message d'une action refusée sur les accès */
export type AccessErrorProps = {
  /** Erreur de l'action */
  error: Error
  /** Texte d'un refus 403 propre à l'action, à la place du texte général */
  forbidden?: string
}
