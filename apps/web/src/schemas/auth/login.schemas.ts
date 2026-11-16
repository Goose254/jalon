// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type { AuthMethods, LoginResponse, SecondFactor } from '@/types/auth/login.types'

/** Nombre de chiffres du code de l'application d'authentification. */
export const TOTP_CODE_LENGTH: number = 6

const SECOND_FACTORS: readonly string[] = ['totp', 'passkey', 'recovery']

/** Problème relevé sur un champ de connexion, avant tout appel. */
export type FieldProblem = 'required'

const emailSchema = z.string().trim().min(1)
const passwordSchema = z.string().min(1)
const totpCodeSchema = z.string().regex(new RegExp(`^\\d{${TOTP_CODE_LENGTH}}$`))
const recoveryCodeSchema = z.string().trim().toLowerCase()
const gitlabSchema = z.object({ gitlab: z.literal(true) })
const loginResponseSchema = z.object({ factors: z.array(z.string()) })

/** Une adresse e-mail est obligatoire ; sa validité est décidée par le serveur. */
export const checkEmail = (value: string): FieldProblem | null =>
  emailSchema.safeParse(value).success ? null : 'required'

/** Un mot de passe est obligatoire ; ses règles sont celles du serveur. */
export const checkLoginPassword = (value: string): FieldProblem | null =>
  passwordSchema.safeParse(value).success ? null : 'required'

/** Vrai pour un code d'authentificateur complet : six chiffres. */
export const isTotpCode = (value: string): boolean => totpCodeSchema.safeParse(value).success

/** Un code de secours se saisit en minuscules, sans espace autour. */
export const normalizeRecoveryCode = (value: string): string => recoveryCodeSchema.parse(value)

/** Lit GET /api/auth/methods ; un corps inattendu ne propose que le mot de passe. */
export const parseAuthMethods = (payload: unknown): AuthMethods => ({
  password: true,
  gitlab: gitlabSchema.safeParse(payload).success,
})

/** Lit la réponse de POST /api/auth/login ; refuse un corps sans liste de seconds facteurs. */
export const parseLoginResponse = (payload: unknown): LoginResponse => ({
  factors: loginResponseSchema
    .parse(payload)
    .factors.filter((factor: string): factor is SecondFactor => SECOND_FACTORS.includes(factor)),
})
