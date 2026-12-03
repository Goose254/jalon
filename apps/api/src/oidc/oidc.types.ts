/** Ce que le départ de la connexion confie au serveur pour reconnaître le retour. */
export type OidcTransaction = {
  state: string
  nonce: string
  codeVerifier: string
  /** Jeton d'invitation à accepter avec le fournisseur, sinon `null`. */
  invitationToken: string | null
  /** Rattachement ou nouvelle authentification d'un compte connecté : le compte et l'empreinte de la session qui a lancé le départ, sinon `null`. */
  link: OidcLink | null
  createdAt: number
}

/** Ce qui lie une transaction à la session qui l'a démarrée, et ce qu'elle doit produire : un rattachement ou une preuve de présence. */
export type OidcLink = { userId: string; sessionRef: string; purpose: 'link' | 'reauth' }

export type NewOidcTransaction = Omit<OidcTransaction, 'createdAt'>

/** Identité vérifiée lue dans le jeton d'identité ; le reste de la réponse du fournisseur est jeté. */
export type OidcProfile = {
  subject: string
  /** Adresse confirmée par le fournisseur, en minuscules. */
  email: string
  name: string
  username: string
  /** Instant de l'authentification de la personne chez le fournisseur (secondes depuis l'époque), `null` quand le jeton n'en porte pas. */
  authTime: number | null
}

/** Paramètres du départ : tout ce que l'URL d'autorisation embarque. */
export type AuthorizationParams = {
  state: string
  nonce: string
  codeChallenge: string
  /** Demande au fournisseur d'authentifier la personne de nouveau (`prompt=login` et `max_age`). */
  reauthenticate?: boolean
}

/** Motif d'un refus : il ne va qu'au journal d'audit, jamais au navigateur. */
export type OidcFailureReason =
  | 'provider_unavailable'
  | 'provider_error'
  | 'no_transaction'
  | 'transaction_expired'
  | 'state_mismatch'
  | 'token_error'
  | 'id_token_invalid'
  | 'email_missing'
  | 'email_unverified'
  | 'account_deactivated'
  | 'account_not_admitted'
  | 'access_request_refused'
  | 'link_session'
  | 'reauth_stale'
  | 'reauth_identity'
  | 'identity_taken'
  | 'identity_already_linked'
  | 'internal_error'
