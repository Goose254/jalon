/** Mode de connexion d'un compte : mot de passe propre à Jalon ou GitLab */
export type SignInMethod = 'local' | 'gitlab'

/** Réponse de GET /api/account/security */
export type SecuritySummary = {
  /** Mode de connexion du compte */
  signInMethod: SignInMethod
  /** Détermine si le compte a un mot de passe */
  passwordSet: boolean
  /** Détermine si une application d'authentification est configurée */
  totpEnrolled: boolean
  /** Nombre de clés d'accès enregistrées */
  passkeyCount: number
  /** Nombre de codes de secours encore valables */
  recoveryCodesLeft: number
  /** Règles des mots de passe de l'instance, absentes d'un serveur plus ancien */
  passwordPolicy?: { minLength: number; maxLength: number }
  /** Comment le compte peut se connecter : avec son mot de passe, avec le fournisseur de connexion unique, ou les deux */
  signInMethods?: SignInMethods
  /** Fin de validité (ISO) de l'authentification récente de la session, ou null */
  recentAuthUntil?: string | null
}

/** Moyens de connexion d'un compte */
export type SignInMethods = {
  /** Le compte a un mot de passe : il peut se connecter avec, puis un second facteur */
  password: boolean
  /** Le compte est associé au fournisseur de connexion unique, que l'instance propose */
  provider: boolean
}

/** Preuve de présence jointe à un changement sensible : le mot de passe actuel, ou l'authentification récente de la session */
export type ReauthProof = { currentPassword: string } | { recentAuth: true }

/** Secret d'une application d'authentification en cours de remplacement, à afficher une fois */
export type TotpSecret = {
  /** Clé à saisir à la main */
  secret: string
  /** Adresse otpauth encodée dans le code QR */
  otpauthUri: string
}

/** Dix nouveaux codes de secours, remis une seule fois */
export type NewRecoveryCodes = {
  /** Codes à usage unique */
  recoveryCodes: readonly string[]
}

/** Motifs de refus d'un nouveau mot de passe, portés par un 400 */
export type PasswordChangeReason = 'too_short' | 'too_long' | 'common'

/** Changement ou première définition du mot de passe */
export type PasswordChange = {
  /** Preuve de présence */
  proof: ReauthProof
  /** Nouveau mot de passe */
  newPassword: string
}

/** Confirmation de l'application d'authentification de remplacement */
export type TotpConfirmation = {
  /** Preuve de présence */
  proof: ReauthProof
  /** Code à six chiffres */
  code: string
}

/** Nature d'un échec d'action sur le compte, ramenée à ce que l'interface distingue */
export type AccountFailureKind =
  | 'wrongPassword'
  | 'reauthRequired'
  | 'rejected'
  | 'conflict'
  | 'throttled'
  | 'unauthorized'
  | 'notFound'
  | 'unknown'
