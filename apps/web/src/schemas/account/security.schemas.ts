// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type {
  NewRecoveryCodes,
  PasswordChangeReason,
  SecuritySummary,
  TotpSecret,
} from '@/types/account/security.types'

/** Longueur minimale d'un mot de passe, la seule règle dure du serveur. */
export const PASSWORD_MIN_LENGTH: number = 12

/** Longueur d'un code à usage unique de l'application d'authentification. */
const TOTP_CODE_PATTERN: RegExp = /^\d{6}$/

const securitySummarySchema = z.object({
  signInMethod: z.enum(['local', 'gitlab']),
  passwordSet: z.boolean(),
  totpEnrolled: z.boolean(),
  passkeyCount: z.number(),
  recoveryCodesLeft: z.number(),
  passwordPolicy: z.object({ minLength: z.number(), maxLength: z.number() }).optional(),
  signInMethods: z.object({ password: z.boolean(), provider: z.boolean() }).optional(),
  recentAuthUntil: z.string().nullable().optional(),
})

const totpSecretSchema = z.object({ secret: z.string(), otpauthUri: z.string() })

const recoveryCodesSchema = z.object({ recoveryCodes: z.array(z.string()) })

const passwordReasonSchema = z.object({ reason: z.enum(['too_short', 'too_long', 'common']) })

/** Lit GET /api/account/security. */
export const parseSecuritySummary = (payload: unknown): SecuritySummary =>
  securitySummarySchema.parse(payload)

/** Lit la réponse de POST /api/account/totp/start. */
export const parseTotpSecret = (payload: unknown): TotpSecret => totpSecretSchema.parse(payload)

/** Lit la réponse de POST /api/account/recovery-codes/regenerate. */
export const parseNewRecoveryCodes = (payload: unknown): NewRecoveryCodes =>
  recoveryCodesSchema.parse(payload)

/** Lit le motif d'un 400 sur le mot de passe ; absent ou inconnu, null. */
export const parsePasswordReason = (payload: unknown): PasswordChangeReason | null => {
  const parsed = passwordReasonSchema.safeParse(payload)

  return parsed.success ? parsed.data.reason : null
}

/** Formulaire du changement de mot de passe : le nouveau a la longueur requise, et le mot de passe actuel est saisi quand c'est lui qui prouve la présence. */
export const passwordFormSchema = z.object({
  currentPassword: z.string().min(1, 'currentRequired').optional(),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH, 'tooShort'),
})

/** Détermine si la saisie est un code à six chiffres. */
export const isTotpCode = (value: string): boolean => TOTP_CODE_PATTERN.test(value)
