// -- Imports internes --
import type { ActivityCursor } from './activity.types.js'

const PATTERN = /^(\d{1,16})\.([a-z]{1,4}:[0-9a-f-]{36})$/

/** Curseur opaque : l'instant en millisecondes et la clé de l'événement, en base64url. */
export const encodeActivityCursor = (cursor: ActivityCursor): string =>
  Buffer.from(`${cursor.at.getTime()}.${cursor.key}`).toString('base64url')

/** Lit un curseur produit par `encodeActivityCursor` ; `null` pour toute autre valeur. */
export const decodeActivityCursor = (value: string): ActivityCursor | null => {
  const match = PATTERN.exec(Buffer.from(value, 'base64url').toString('utf8'))
  if (match === null) {
    return null
  }
  const at = new Date(Number(match[1]))

  return Number.isNaN(at.getTime()) ? null : { at, key: match[2] as string }
}
