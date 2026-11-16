// -- Imports internes --
import type { AuditCursor } from './audit.types.js'

const CURSOR_PATTERN = /^([0-9]{1,16})\.([0-9a-f-]{36})$/

/** Curseur opaque : l'instant en millisecondes et l'identifiant, en base64url. */
export const encodeCursor = (cursor: AuditCursor): string =>
  Buffer.from(`${cursor.createdAt.getTime()}.${cursor.id}`).toString('base64url')

/** Lit un curseur produit par `encodeCursor` ; `null` pour toute autre valeur. */
export const decodeCursor = (value: string): AuditCursor | null => {
  const match = CURSOR_PATTERN.exec(Buffer.from(value, 'base64url').toString('utf8'))
  if (match === null) {
    return null
  }
  const createdAt = new Date(Number(match[1]))

  return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id: match[2] as string }
}
