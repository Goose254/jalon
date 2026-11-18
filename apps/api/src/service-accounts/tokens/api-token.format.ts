// -- Imports bibliothèques --
import { createHash, randomBytes } from 'node:crypto'

// -- Imports internes --
import { safeEqual } from '../../crypto/token.js'

/** Préfixe reconnaissable d'un jeton d'API (les outils d'analyse de secrets le cherchent). */
export const API_TOKEN_PREFIX = 'jln_'

const BODY_LENGTH = 43
const CHECK_LENGTH = 6

/** Somme de contrôle publique : elle ne protège rien, elle écarte un jeton tronqué ou mal copié avant toute recherche. */
const checksum = (body: string): string =>
  createHash('sha256')
    .update(`${API_TOKEN_PREFIX}${body}`)
    .digest('base64url')
    .slice(0, CHECK_LENGTH)

/** Jeton neuf : le préfixe, 256 bits aléatoires en base64url, puis la somme de contrôle (53 caractères en tout). */
export const generateApiToken = (): string => {
  const body = randomBytes(32).toString('base64url')

  return `${API_TOKEN_PREFIX}${body}${checksum(body)}`
}

const SHAPE = new RegExp(`^${API_TOKEN_PREFIX}[A-Za-z0-9_-]{${BODY_LENGTH + CHECK_LENGTH}}$`)

/** Forme et somme de contrôle d'un jeton : tout le reste est refusé sans aucun accès à la base. */
export const isApiToken = (value: unknown): value is string => {
  if (typeof value !== 'string' || !SHAPE.test(value)) {
    return false
  }
  const body = value.slice(API_TOKEN_PREFIX.length, API_TOKEN_PREFIX.length + BODY_LENGTH)

  return safeEqual(value.slice(-CHECK_LENGTH), checksum(body))
}

/** Les quatre derniers caractères, que la liste des jetons montre pour les reconnaître. */
export const lastFourOf = (token: string): string => token.slice(-4)

/** Le jeton d'un en-tête `Authorization: Bearer <jeton>`, ou `null` pour tout autre schéma ou forme. */
export const bearerOf = (header: string | undefined): string | null => {
  const match = header === undefined ? null : /^Bearer ([^\s]+)$/.exec(header)

  return match?.[1] ?? null
}
