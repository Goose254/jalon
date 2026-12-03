/** Ce qu'une connexion permet : la lecture seule, ou la lecture et l'écriture. */
export type ConnectionAccess = 'read' | 'write'

/** Projets et espaces qu'une connexion atteint ; `null` : tous ceux que la personne lit. */
export type ConnectionLimits = { projects: string[]; spaces: string[] } | null

/** Un client inscrit, tel que le serveur d'autorisation le lit. */
export type OAuthClientRecord = {
  id: string
  clientId: string
  name: string | null
  redirectUris: string[]
  refreshAllowed: boolean
  /** Date de l'inscription, que l'écran de consentement montre. */
  createdAt: Date
}

/** Une demande d'autorisation validée, gardée côté serveur jusqu'à la décision de la personne. */
export type PendingAuthorization = {
  id: string
  /** Empreinte du témoin du navigateur qui a ouvert la demande : un autre navigateur ne la voit pas. */
  binderHash: string
  clientDbId: string
  clientId: string
  /** L'adresse de retour telle que la demande l'a donnée, comparée à celle de la demande de jeton. */
  redirectUri: string
  /** L'adresse vers laquelle le navigateur repart : l'adresse inscrite qui correspond. */
  redirectTarget: string
  codeChallenge: string
  resource: string
  state: string | null
  /** Vrai quand le client a demandé l'écriture, ou n'a demandé aucune portée connue. */
  offersWrite: boolean
}

/** Ce qu'un code d'autorisation délivre : tout ce que la personne a choisi, lié au client et à sa demande. */
export type CodeGrant = {
  userId: string
  clientDbId: string
  clientId: string
  redirectUri: string
  codeChallenge: string
  resource: string
  access: ConnectionAccess
  limits: ConnectionLimits
}

/** Une connexion telle que l'écran du compte et l'administration la montrent. */
export type ConnectionView = {
  id: string
  /** Nom déclaré par l'application, jamais vérifié ; `null` quand elle n'en a pas donné. */
  clientName: string | null
  access: ConnectionAccess
  /** Projets et espaces nommés ; `null` : tous ceux que la personne lit. */
  limits: {
    projects: { id: string; key: string | null; name: string | null }[]
    spaces: { id: string; key: string | null; name: string | null }[]
  } | null
  createdAt: Date
  expiresAt: Date
  lastUsedAt: Date | null
  lastUsedIp: string | null
}

/** Pourquoi une connexion a été révoquée ; écrit dans la connexion et dans le journal d'audit. */
export type RevokeReason =
  | 'person'
  | 'administrator'
  | 'sessions_revoked'
  | 'deactivated'
  | 'reset'
  | 'client'
  | 'code_replay'
  | 'refresh_reuse'
  | 'password_changed'
  | 'other_sessions_revoked'
  | 'totp_replaced'
  | 'totp_removed'
  | 'passkey_removed'
  | 'email_changed'
