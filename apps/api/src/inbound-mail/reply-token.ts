/*
 * Jetons des adresses du courriel entrant. Le jeton d'un projet est un tirage aléatoire, conservé chiffré. Celui d'une
 * réponse est sans état : il porte le ticket, une échéance et la version de la clé, et sa signature lie le compte
 * destinataire, qui n'y figure pas (une partie locale d'adresse ne dépasse pas 64 caractères). La clé se dérive de
 * `APP_ENCRYPTION_KEY` : changer celle-ci invalide toutes les adresses de réponse.
 */

// -- Imports bibliothèques --
import { createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'

/** Durée de validité d'une adresse de réponse. */
export const REPLY_TOKEN_DAYS = 30

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'
const DAY_MS = 24 * 60 * 60 * 1000
const MAC_BYTES = 10
const PAYLOAD_BYTES = 16 + 2 + 1 + MAC_BYTES
/** Longueur d'un jeton de réponse en base32 : 29 octets. */
export const REPLY_TOKEN_LENGTH = Math.ceil((PAYLOAD_BYTES * 8) / 5)
/** Longueur d'un jeton de projet : 16 octets aléatoires. */
export const ADDRESS_TOKEN_LENGTH = 26

/** Clé des signatures du courriel entrant et sa version, un octet tiré de son empreinte. */
export type InboundKey = { secret: Buffer; version: number }

export type ReplyCheck =
  { ok: true; issueId: string } | { ok: false; reason: 'token_invalid' | 'token_expired' }

/** Base32 en minuscules sans bourrage : une partie locale d'adresse n'est pas toujours sensible à la casse. */
export const base32 = (bytes: Buffer): string => {
  let out = ''
  let buffer = 0
  let bits = 0
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET.charAt((buffer >>> (bits - 5)) & 31)
      bits -= 5
    }
  }
  if (bits > 0) {
    out += ALPHABET.charAt((buffer << (5 - bits)) & 31)
  }

  return out
}

const fromBase32 = (text: string): Buffer | null => {
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (const char of text) {
    const value = ALPHABET.indexOf(char)
    if (value === -1) {
      return null
    }
    buffer = ((buffer << 5) | value) & 0xffff
    bits += 5
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }

  return Buffer.from(bytes)
}

/** Dérive la clé du courriel entrant de la clé de chiffrement de l'instance (32 octets en base64). */
export const inboundKeyFrom = (encryptionKey: string): InboundKey => {
  const secret = Buffer.from(
    hkdfSync('sha256', Buffer.from(encryptionKey, 'base64'), Buffer.alloc(0), 'jalon:mail-in', 32),
  )

  return { secret, version: createHash('sha256').update(secret).digest()[0] ?? 0 }
}

/** Valeur de l'en-tête qui marque le courrier envoyé par cette instance. */
export const ownMailTag = (key: InboundKey): string =>
  createHmac('sha256', key.secret).update('own-mail').digest('hex').slice(0, 32)

/** Jeton aléatoire de l'adresse d'un projet. */
export const generateAddressToken = (): string => base32(randomBytes(16))

export const isAddressToken = (value: string): boolean =>
  new RegExp(`^[a-z2-7]{${ADDRESS_TOKEN_LENGTH}}$`).test(value)

const uuidBytes = (id: string): Buffer => Buffer.from(id.replace(/-/g, ''), 'hex')

const uuidOf = (bytes: Buffer): string => {
  const hex = bytes.toString('hex')

  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const mac = (key: InboundKey, userId: string, issueId: string, expiry: number): Buffer =>
  createHmac('sha256', key.secret)
    .update(`reply|${key.version}|${userId}|${issueId}|${expiry}`)
    .digest()
    .subarray(0, MAC_BYTES)

/** Jeton de réponse d'un compte sur un ticket, valable `REPLY_TOKEN_DAYS` jours à partir de `now`. */
export const signReply = (key: InboundKey, userId: string, issueId: string, now: Date): string => {
  const expiry = Math.floor(now.getTime() / DAY_MS) + REPLY_TOKEN_DAYS
  const head = Buffer.alloc(3)
  head.writeUInt16BE(expiry, 0)
  head.writeUInt8(key.version, 2)

  return base32(Buffer.concat([uuidBytes(issueId), head, mac(key, userId, issueId, expiry)]))
}

/**
 * Vérifie un jeton de réponse pour le compte qui écrit : la signature ne vaut que pour le compte destinataire du
 * courriel d'origine, si bien qu'un jeton relayé par un autre compte est refusé comme invalide.
 */
export const verifyReply = (
  key: InboundKey,
  token: string,
  userId: string,
  now: Date,
): ReplyCheck => {
  const raw = token.length === REPLY_TOKEN_LENGTH ? fromBase32(token) : null
  if (raw === null || raw.length !== PAYLOAD_BYTES) {
    return { ok: false, reason: 'token_invalid' }
  }
  const issueId = uuidOf(raw.subarray(0, 16))
  const expiry = raw.readUInt16BE(16)
  if (raw.readUInt8(18) !== key.version) {
    return { ok: false, reason: 'token_invalid' }
  }
  if (!timingSafeEqual(raw.subarray(19), mac(key, userId, issueId, expiry))) {
    return { ok: false, reason: 'token_invalid' }
  }
  if (expiry < Math.floor(now.getTime() / DAY_MS)) {
    return { ok: false, reason: 'token_expired' }
  }

  return { ok: true, issueId }
}
