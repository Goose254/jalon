// -- Imports bibliothèques --
import { createHash, randomBytes } from 'node:crypto'

// -- Imports internes --
import { safeEqual } from './token.js'

const BODY_LENGTH = 43
const CHECK_LENGTH = 6

/** Un genre de jeton porteur : un préfixe reconnaissable (les outils d'analyse de secrets le cherchent), puis le corps. */
export type PrefixedToken = {
  prefix: string
  /** Jeton neuf : le préfixe, 256 bits aléatoires en base64url, puis la somme de contrôle. */
  generate: () => string
  /** Forme et somme de contrôle : tout le reste est refusé sans aucun accès à la base. */
  matches: (value: unknown) => value is string
}

/**
 * Jetons à préfixe. La somme de contrôle est publique : elle ne protège rien, elle écarte un jeton tronqué, mal copié ou
 * d'un autre genre avant toute recherche.
 */
export const prefixedToken = (prefix: string): PrefixedToken => {
  const checksum = (body: string): string =>
    createHash('sha256').update(`${prefix}${body}`).digest('base64url').slice(0, CHECK_LENGTH)
  const shape = new RegExp(`^${prefix}[A-Za-z0-9_-]{${BODY_LENGTH + CHECK_LENGTH}}$`)

  return {
    prefix,
    generate: (): string => {
      const body = randomBytes(32).toString('base64url')

      return `${prefix}${body}${checksum(body)}`
    },
    matches: (value: unknown): value is string => {
      if (typeof value !== 'string' || !shape.test(value)) {
        return false
      }
      const body = value.slice(prefix.length, prefix.length + BODY_LENGTH)

      return safeEqual(value.slice(-CHECK_LENGTH), checksum(body))
    },
  }
}
