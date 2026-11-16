// -- Imports bibliothèques --
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { z } from 'zod'

const encoded = z.string().min(1).max(16_384)
const clientExtensionResults = z.looseObject({})

export const DEFAULT_PASSKEY_NAME = "Clé d'accès"

/** Nom donné à une clé d'accès par son titulaire. */
export const passkeyNameSchema = z.string().trim().min(1).max(100)

const registrationSchema = z.object({
  id: encoded,
  rawId: encoded,
  type: z.literal('public-key'),
  clientExtensionResults,
  authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
  response: z.object({
    clientDataJSON: encoded,
    attestationObject: encoded,
    transports: z.array(z.string().max(32)).max(10).optional(),
  }),
})

const authenticationSchema = z.object({
  id: encoded,
  rawId: encoded,
  type: z.literal('public-key'),
  clientExtensionResults,
  authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional(),
  response: z.object({
    clientDataJSON: encoded,
    authenticatorData: encoded,
    signature: encoded,
    userHandle: encoded.optional(),
  }),
})

/** Corps d'une inscription de clé : la réponse du navigateur et un nom facultatif. */
export const registrationBody = z.object({
  response: registrationSchema,
  name: passkeyNameSchema.optional(),
})

/** Corps d'une connexion par clé : la réponse du navigateur. */
export const authenticationBody = z.object({ response: authenticationSchema })

export type RegistrationBody = {
  response: RegistrationResponseJSON
  name?: string | undefined
}

export type AuthenticationBody = { response: AuthenticationResponseJSON }
