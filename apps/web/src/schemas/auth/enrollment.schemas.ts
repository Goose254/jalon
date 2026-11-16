// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type {
  Invitation,
  PasswordRefusalReason,
  RecoveryCodes,
  TotpEnrollment,
} from '@/types/auth/enrollment.types'

/** Longueur minimale d'un mot de passe, la seule règle dure du serveur. */
export const PASSWORD_MIN_LENGTH: number = 12

/** Problème relevé sur le nouveau mot de passe, avant tout appel. */
export type NewPasswordProblem = 'tooShort' | 'mismatch'

const newPasswordSchema = z
  .object({
    password: z.string().min(PASSWORD_MIN_LENGTH, 'tooShort'),
    confirmation: z.string(),
  })
  .refine(
    ({ password, confirmation }: { password: string; confirmation: string }): boolean =>
      password === confirmation,
    {
      path: ['confirmation'],
      message: 'mismatch',
    },
  )

const invitationSchema = z.object({ email: z.string(), purpose: z.enum(['invite', 'reset']) })

const refusalSchema = z.object({ reason: z.enum(['too_short', 'too_long', 'common']) })

const totpEnrollmentSchema = z.object({ secret: z.string(), otpauthUri: z.string() })

const recoveryCodesSchema = z.object({ recoveryCodes: z.array(z.string()) })

/** Contrôle la longueur du mot de passe puis sa confirmation. */
export const checkNewPassword = (
  password: string,
  confirmation: string,
): NewPasswordProblem | null => {
  const result = newPasswordSchema.safeParse({ password, confirmation })

  return result.success ? null : (result.error.issues[0]?.message as NewPasswordProblem)
}

/** Lit GET /api/auth/invitations/:token. */
export const parseInvitation = (payload: unknown): Invitation => invitationSchema.parse(payload)

/** Lit le motif d'un 400 sur le mot de passe ; absent ou inconnu, null. */
export const parsePasswordRefusal = (payload: unknown): PasswordRefusalReason | null => {
  const parsed = refusalSchema.safeParse(payload)

  return parsed.success ? parsed.data.reason : null
}

/** Lit la réponse de POST /api/auth/enrollment/totp/start. */
export const parseTotpEnrollment = (payload: unknown): TotpEnrollment =>
  totpEnrollmentSchema.parse(payload)

/** Lit la liste des codes de secours remise à la confirmation d'un facteur. */
export const parseRecoveryCodes = (payload: unknown): RecoveryCodes =>
  recoveryCodesSchema.parse(payload)
