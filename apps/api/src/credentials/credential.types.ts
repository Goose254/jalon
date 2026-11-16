export type TotpRow = {
  secretEncrypted: string
  confirmedAt: Date | null
  lastAcceptedStep: number | null
}

export type RecoveryCodeRow = {
  id: string
  hash: string
}

/** Motif de refus d'un mot de passe, sans le mot de passe. */
export type PasswordProblem = 'too_short' | 'too_long' | 'common'

/** Ce qu'un compte possède comme facteurs. */
export type CredentialSummary = {
  passwordSet: boolean
  totpEnrolled: boolean
  passkeyCount: number
  recoveryCodesLeft: number
}
