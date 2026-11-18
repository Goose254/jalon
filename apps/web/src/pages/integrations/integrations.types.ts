/** Propriétés du message d'un refus sur les intégrations */
export type IntegrationErrorProps = {
  /** Erreur de l'action */
  error: Error
  /** Texte d'un refus 403 propre à l'action, à la place du texte général */
  forbidden?: string
}
