/** Réponse de GET /api/auth/me */
export type MeResponse = {
  /** Identifiant du compte */
  id: string
  /** Adresse e-mail du compte */
  email: string
  /** Nom affiché dans l'interface */
  displayName: string
  /** Détermine si la personne administre l'instance */
  isInstanceAdmin: boolean
}
