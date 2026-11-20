/** Brouillon de la connexion unique ; le secret n'est jamais prérempli */
export type SsoDraft = {
  /** Adresse de l'émetteur */
  issuer: string
  /** Identifiant du client */
  clientId: string
  /** Secret saisi ; vide, celui qui est enregistré est gardé */
  clientSecret: string
  /** Libellé du bouton de connexion */
  buttonLabel: string
  /** Détermine si une première connexion inconnue crée une demande d'accès */
  accessRequests: boolean
}
