// -- Imports bibliothèques --
import { createHmac } from 'node:crypto'

/** HMAC-SHA-256 du message avec le secret, en hexadécimal. */
export const hmacSha256Hex = (secret: string, message: string): string =>
  createHmac('sha256', secret).update(message).digest('hex')
