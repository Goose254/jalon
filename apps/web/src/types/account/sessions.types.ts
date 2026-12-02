/** Session ouverte du compte connecté */
export type AccountSession = {
  /** Référence de la session, sans valeur d'authentification */
  ref: string
  /** Agent utilisateur de l'appareil, ou null s'il est inconnu */
  userAgent: string | null
  /** Adresse IP, ou null si elle est inconnue */
  ip: string | null
  /** Dernière activité, au format ISO */
  lastSeenAt: string
  /** Détermine si c'est la session de la requête */
  current: boolean
}

/** Réponse de POST /api/account/sessions/revoke-others */
export type RevokedSessions = {
  /** Nombre de sessions fermées */
  revoked: number
  /** Nombre d'assistants déconnectés */
  revokedAssistants: number
}
