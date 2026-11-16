// -- Imports bibliothèques --
import { isIP } from 'node:net'

import type { Request } from 'express'

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i

const normalize = (address: string): string =>
  MAPPED_IPV4.exec(address)?.[1] ?? address.toLowerCase()

/**
 * Adresse du client pour les limites de débit et le journal d'audit. Sans relais de confiance
 * (`hops` à 0) c'est l'adresse de la socket : `X-Forwarded-For` est ignoré, un client ne peut pas
 * choisir son adresse. Avec `hops` relais, c'est la `hops`-ième adresse en partant de la droite, celle
 * que le relais le plus proche de l'API a ajoutée ; si la liste est plus courte ou illisible, la
 * socket reste la référence.
 */
export const clientAddress = (request: Request, hops: number): string | null => {
  const socket = request.socket.remoteAddress
  const fallback = socket === undefined ? null : normalize(socket)
  if (hops <= 0) {
    return fallback
  }

  const header = request.headers['x-forwarded-for']
  const entries = (Array.isArray(header) ? header.join(',') : (header ?? ''))
    .split(',')
    .map((entry) => entry.trim())
  const chosen = entries[entries.length - hops]

  return chosen !== undefined && isIP(chosen) !== 0 ? normalize(chosen) : fallback
}
