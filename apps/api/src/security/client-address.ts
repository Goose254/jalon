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

/** Les huit groupes d'une adresse IPv6, développée ; `null` quand ce n'en est pas une. */
const ipv6Groups = (address: string): string[] | null => {
  if (isIP(address) !== 6) {
    return null
  }
  const bare = address.split('%')[0] ?? ''
  // Une adresse qui finit en notation IPv4 (`::ffff:1.2.3.4`, `64:ff9b::1.2.3.4`) en porte les deux derniers groupes.
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(bare)
  const hex =
    dotted === null
      ? bare
      : bare.slice(0, dotted.index) +
        [
          ((Number(dotted[1]) << 8) | Number(dotted[2])).toString(16),
          ((Number(dotted[3]) << 8) | Number(dotted[4])).toString(16),
        ].join(':')
  const [head = '', tail] = hex.split('::')
  const left = head === '' ? [] : head.split(':')
  const right = tail === undefined || tail === '' ? [] : tail.split(':')
  const middle =
    tail === undefined ? [] : new Array<string>(8 - left.length - right.length).fill('0')

  return [...left, ...middle, ...right].map((group) => group.toLowerCase().padStart(4, '0'))
}

/**
 * Sujet d'une limite de débit par adresse : une adresse IPv4 telle quelle, une adresse IPv6 réduite à son préfixe /64,
 * qu'un seul abonné reçoit en entier et dont il peut changer chaque adresse à volonté.
 */
export const rateSubjectOf = (address: string | null): string => {
  if (address === null) {
    return 'unknown'
  }
  const groups = ipv6Groups(address)

  return groups === null ? address : `${groups.slice(0, 4).join(':')}::/64`
}
