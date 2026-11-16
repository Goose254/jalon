// -- Imports bibliothèques --
import { ZodError } from 'zod'

// -- Imports internes --
import { ApiClientError } from '@/services/api/client'

/** Statut HTTP d'une erreur de l'API ; undefined pour toute autre erreur. */
export const statusOf = (error: unknown): number | undefined =>
  error instanceof ApiClientError ? error.status : undefined

/** Détermine si l'erreur est un refus de droits (403) : la personne n'administre plus l'instance. */
export const isForbidden = (error: unknown): boolean => statusOf(error) === 403

/** Détermine si l'erreur est un refus d'état (409) : règle de protection ou état du compte. */
export const isConflict = (error: unknown): boolean => statusOf(error) === 409

/** Détermine si la réponse du serveur n'a pas la forme attendue. */
export const isInvalidResponse = (error: unknown): boolean => error instanceof ZodError
