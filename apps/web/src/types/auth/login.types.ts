/** Seconds facteurs que l'API peut proposer à la connexion */
export type SecondFactor = 'totp' | 'passkey' | 'recovery'

/** Réponse de GET /api/auth/methods : les méthodes de connexion offertes par l'instance */
export type AuthMethods = {
  /** Détermine si la connexion par mot de passe est offerte */
  password: boolean
  /** Détermine si la connexion unique est offerte */
  gitlab: boolean
  /** Libellé du fournisseur de la connexion unique, repris par le bouton */
  ssoLabel: string
}

/** Identifiants saisis au premier pas de la connexion */
export type LoginCredentials = {
  /** Adresse e-mail du compte */
  email: string
  /** Mot de passe du compte */
  password: string
}

/** Réponse de POST /api/auth/login : les seconds facteurs disponibles pour ce compte */
export type LoginResponse = {
  /** Seconds facteurs, dans l'ordre de préférence de l'API */
  factors: readonly SecondFactor[]
}
