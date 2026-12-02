// -- Imports internes --
import { ACCESS_TOKEN_PREFIX, REFRESH_TOKEN_PREFIX } from './oauth.constants.js'
import { prefixedToken } from '../crypto/prefixed-token.js'

/** Jeton d'accès d'une connexion d'assistant : valable sur `/api/mcp` seulement. */
export const ACCESS_TOKEN = prefixedToken(ACCESS_TOKEN_PREFIX)

/** Jeton de rafraîchissement d'une connexion : valable au point d'entrée des jetons seulement, une fois. */
export const REFRESH_TOKEN = prefixedToken(REFRESH_TOKEN_PREFIX)

/** Vrai quand la valeur porte le préfixe d'un jeton d'accès de connexion, avant toute vérification de forme. */
export const looksPersonal = (value: string): boolean => value.startsWith(ACCESS_TOKEN_PREFIX)
