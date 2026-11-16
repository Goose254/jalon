// -- Imports bibliothèques --
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const VERSION = 'v1'
const IV_BYTES = 12
const TAG_BYTES = 16

/** Chiffre un texte en AES-256-GCM ; le résultat `v1.<iv + tag + chiffré en base64url>` se déchiffre avec `open`. */
export const seal = (plaintext: string, key: Buffer): string => {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])

  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`
}

/** Déchiffre une valeur produite par `seal` ; lève une erreur si la clé, la version ou l'intégrité ne conviennent pas. */
export const open = (sealed: string, key: Buffer): string => {
  const [version, payload, ...rest] = sealed.split('.')
  if (version !== VERSION || payload === undefined || rest.length > 0) {
    throw new Error('Valeur chiffrée illisible.')
  }
  const raw = Buffer.from(payload, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES))
  decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES))

  return Buffer.concat([
    decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
    decipher.final(),
  ]).toString('utf8')
}
