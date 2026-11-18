/*
 * Les entrées de la liste des destinations : un hôte exact, avec un port éventuel, ou un hôte précédé d'une seule étoile
 * (`*.example.com`, qui couvre `a.example.com` mais ni `example.com` ni `a.b.example.com`). Sans port, seul le port par
 * défaut du schéma convient ; avec un port, celui-là seulement.
 */

// -- Imports bibliothèques --
import { isIP } from 'node:net'

export type Destination = { host: string; port: number | null; wildcard: boolean }

const defaultPort = (url: URL): number => (url.protocol === 'https:' ? 443 : 80)

/** Hôte et port d'une saisie, ou `null` quand elle n'est pas un hôte (chemin, identifiants, espace, étoile mal placée). */
const splitHostPort = (value: string): { host: string; port: string | null } | null => {
  const bracketed = /^(\[[0-9a-f:.]+\])(?::(\d{1,5}))?$/i.exec(value)
  if (bracketed !== null) {
    return { host: bracketed[1] ?? '', port: bracketed[2] ?? null }
  }
  const plain = /^([^:\s/?#@\\[\]]+)(?::(\d{1,5}))?$/.exec(value)

  return plain === null ? null : { host: plain[1] ?? '', port: plain[2] ?? null }
}

/** Forme canonique d'une entrée (minuscules, hôte punycode, `:443` retiré), ou `null` quand elle est invalide. */
export const parseDestination = (raw: string): Destination | null => {
  const split = splitHostPort(raw.trim().toLowerCase())
  if (split === null) {
    return null
  }
  const wildcard = split.host.startsWith('*.')
  const bare = wildcard ? split.host.slice(2) : split.host
  if (bare.includes('*')) {
    return null
  }
  let url: URL
  try {
    url = new URL(`https://${bare}${split.port === null ? '' : `:${split.port}`}`)
  } catch {
    return null
  }
  const port = url.port === '' ? (split.port === null ? null : 443) : Number(url.port)
  const literal = isIP(url.hostname.replace(/^\[|\]$/g, '')) !== 0
  if (
    url.pathname !== '/' ||
    (port !== null && (port < 1 || port > 65535)) ||
    (wildcard && (literal || url.hostname.split('.').length < 2 || url.hostname.endsWith('.')))
  ) {
    return null
  }

  return { host: url.hostname, port: port === 443 ? null : port, wildcard }
}

/** La forme texte d'une entrée, telle qu'elle est gardée et affichée. */
export const formatDestination = (destination: Destination): string =>
  `${destination.wildcard ? '*.' : ''}${destination.host}${destination.port === null ? '' : `:${destination.port}`}`

/** Vrai quand l'adresse cible un hôte et un port couverts par l'une des entrées. */
export const isDestinationAllowed = (target: URL, entries: readonly string[]): boolean => {
  const port = target.port === '' ? defaultPort(target) : Number(target.port)

  return entries.some((entry) => {
    const destination = parseDestination(entry)
    if (destination === null) {
      return false
    }
    if ((destination.port ?? defaultPort(target)) !== port) {
      return false
    }
    if (!destination.wildcard) {
      return target.hostname === destination.host
    }
    const suffix = `.${destination.host}`

    return (
      target.hostname.endsWith(suffix) && !target.hostname.slice(0, -suffix.length).includes('.')
    )
  })
}
