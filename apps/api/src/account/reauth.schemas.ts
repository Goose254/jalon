// -- Imports bibliothèques --
import { z } from 'zod'

type ReauthFields = { currentPassword?: string; recentAuth?: true }

/**
 * Corps d'une route qui exige une authentification récente : `currentPassword` (le mot de passe actuel) ou
 * `recentAuth: true` (s'en remettre au marqueur de la session). L'un ou l'autre est obligatoire : un corps vide reste
 * un 400, jamais un essai silencieux du marqueur.
 */
export const withReauth = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z
    .object({
      ...shape,
      currentPassword: z.string().max(1000).optional(),
      recentAuth: z.literal(true).optional(),
    })
    .refine((body) => {
      const { currentPassword, recentAuth } = body as ReauthFields

      return currentPassword !== undefined || recentAuth === true
    })

/** Le mot de passe actuel à contrôler, ou `undefined` quand la preuve est le marqueur. */
export const passwordOf = (body: object): string | undefined =>
  (body as ReauthFields).currentPassword
