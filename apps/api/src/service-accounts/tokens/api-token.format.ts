// -- Imports internes --
import { prefixedToken } from '../../crypto/prefixed-token.js'

/** Préfixe reconnaissable d'un jeton d'API (les outils d'analyse de secrets le cherchent). */
export const API_TOKEN_PREFIX = 'jln_'

const API_TOKEN = prefixedToken(API_TOKEN_PREFIX)

/** Jeton neuf : le préfixe, 256 bits aléatoires en base64url, puis la somme de contrôle (53 caractères en tout). */
export const generateApiToken = (): string => API_TOKEN.generate()

/** Forme et somme de contrôle d'un jeton : tout le reste est refusé sans aucun accès à la base. */
export const isApiToken = (value: unknown): value is string => API_TOKEN.matches(value)

/** Les quatre derniers caractères, que la liste des jetons montre pour les reconnaître. */
export const lastFourOf = (token: string): string => token.slice(-4)

/** Le jeton d'un en-tête `Authorization: Bearer <jeton>`, ou `null` pour tout autre schéma ou forme. */
export const bearerOf = (header: string | undefined): string | null => {
  const match = header === undefined ? null : /^Bearer ([^\s]+)$/.exec(header)

  return match?.[1] ?? null
}
