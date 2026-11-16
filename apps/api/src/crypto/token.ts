// -- Imports bibliothèques --
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/** Jeton de 256 bits aléatoires en base64url (43 caractères). */
export const generateToken = (): string => randomBytes(32).toString('base64url')

/** Forme exacte d'un jeton produit par `generateToken` : tout le reste est refusé avant toute recherche. */
export const isToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)

/** Empreinte SHA-256 en hexadécimal : seule forme sous laquelle un jeton ou un code est conservé. */
export const hashToken = (value: string): string => createHash('sha256').update(value).digest('hex')

/** Comparaison à temps constant de deux chaînes ; deux longueurs différentes ne sont jamais égales. */
export const safeEqual = (left: string, right: string): boolean => {
  const a = Buffer.from(left)
  const b = Buffer.from(right)

  return a.length === b.length && timingSafeEqual(a, b)
}
