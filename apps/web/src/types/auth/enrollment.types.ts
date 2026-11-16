/** Objet d'un lien reçu : première activation ou réinitialisation du mot de passe */
export type InvitationPurpose = 'invite' | 'reset'

/** Réponse de GET /api/auth/invitations/:token */
export type Invitation = {
  /** Adresse e-mail du compte invité */
  email: string
  /** Objet du lien */
  purpose: InvitationPurpose
}

/** Motifs de refus d'un nouveau mot de passe, portés par un 400 */
export type PasswordRefusalReason = 'too_short' | 'too_long' | 'common'

/** Secret de l'application d'authentification, à afficher une fois pour l'enrôlement */
export type TotpEnrollment = {
  /** Clé à saisir à la main */
  secret: string
  /** Adresse otpauth encodée dans le code QR */
  otpauthUri: string
}

/** Codes de secours remis au premier facteur confirmé ; la liste est vide ensuite */
export type RecoveryCodes = {
  /** Dix codes à usage unique */
  recoveryCodes: readonly string[]
}

/** Second facteur choisi pendant l'activation */
export type EnrollmentFactor = 'totp' | 'passkey'
