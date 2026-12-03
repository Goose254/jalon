/** Identité du fournisseur de connexion unique rattachée au compte */
export type LinkedIdentity = {
  /** Fournisseur de l'identité */
  provider: 'gitlab'
  /** Nom d'utilisateur chez le fournisseur */
  username: string
  /** Date du rattachement, au format ISO */
  linkedAt: string
}

/** Résultat d'un retour du fournisseur sur la page du compte, lu dans l'adresse */
export type IdentityOutcome =
  'linked' | 'taken' | 'unverified' | 'unavailable' | 'failed' | 'reauthenticated' | 'reauthFailed'
