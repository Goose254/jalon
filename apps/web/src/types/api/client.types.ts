// -- Imports bibliothèques --
import type { HTTPMethod } from '@/types/api/api.types'

/** Paramètres de requête ; une valeur absente est ignorée, une liste répète le paramètre */
export type ApiClientParams = Record<
  string,
  string | number | boolean | null | undefined | readonly string[]
>

/** Options d'un appel à l'API */
export type ApiClientConfig = Omit<RequestInit, 'body' | 'method'> & {
  /** Paramètres ajoutés à l'URL */
  params?: ApiClientParams
  /** Corps de la requête, sérialisé en JSON sauf FormData, Blob et chaînes */
  body?: unknown
  /** Méthode HTTP */
  method?: HTTPMethod
  /**
   * Détermine si un 401 renvoie vers la page de connexion
   * @defaultValue true
   */
  redirectOnAuthError?: boolean
}
