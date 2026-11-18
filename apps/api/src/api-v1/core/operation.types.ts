// -- Imports bibliothèques --
import type { ZodType } from 'zod'

/** Clé de métadonnée de la description d'une opération de l'API publique. */
export const OPERATION_KEY = 'jalon:v1-operation'

/** Réponse autre que le JSON principal : un export Markdown, un fichier. */
export type AlternateResponse = {
  contentType: string
  description: string
  /** Schéma de la charge quand elle est du JSON ou du texte ; absent pour un fichier binaire. */
  schema?: ZodType
}

/**
 * Ce qu'une opération de l'API publique est : les schémas qui valident la requête et la réponse, et qui servent aussi
 * à écrire la description OpenAPI. Une seule déclaration par route, jamais de seconde copie des formes.
 */
export type OperationSpec = {
  id: string
  summary: string
  description?: string
  tag: string
  /** Statut d'une réussite ; 200 par défaut. */
  status?: number
  query?: ZodType
  body?: ZodType
  /** Schéma de la réponse JSON ; absent pour une réponse sans contenu (204) ou un fichier. */
  response?: ZodType
  alternates?: readonly AlternateResponse[]
  /** Statuts d'erreur propres à la route, en plus de 401, 429 et de ceux que ses schémas impliquent. */
  errors?: readonly number[]
  /** Vrai quand la route honore `Idempotency-Key`. */
  idempotent?: boolean
}
