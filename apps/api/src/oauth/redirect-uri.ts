// -- Imports internes --
import { MAX_REDIRECT_URI_LENGTH } from './oauth.constants.js'

/** Noms d'hôte de la boucle locale qu'une adresse de retour en `http` peut porter (RFC 8252). */
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', '[::1]', 'localhost'])

/** Hôtes sur lesquels l'administrateur permet une adresse de retour en `https`, en minuscules. */
export type RedirectPolicy = { hosts: readonly string[] }

const parse = (value: string): URL | null => {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

const isLoopbackHttp = (url: URL): boolean =>
  url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) && url.port !== '0'

/**
 * La forme canonique d'une adresse de retour proposée à l'inscription (hôte en minuscules, sans port par défaut), ou
 * `null` quand elle n'est pas acceptable : un autre schéma que `https` ou `http` sur la boucle locale, un fragment, même
 * vide, des identifiants, le port 0.
 */
export const canonicalRedirectUri = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_REDIRECT_URI_LENGTH) {
    return null
  }
  const url = parse(value)
  if (
    url === null ||
    value.includes('#') ||
    url.username !== '' ||
    url.password !== '' ||
    url.port === '0'
  ) {
    return null
  }
  const acceptable = (url.protocol === 'https:' && url.hostname !== '') || isLoopbackHttp(url)

  return acceptable && url.href.length <= MAX_REDIRECT_URI_LENGTH ? url.href : null
}

/**
 * Vrai quand l'adresse peut recevoir la personne : `http` sur la boucle locale, toujours (assistants en ligne de
 * commande ou de bureau), ou `https` sur un hôte que l'administrateur a listé. Jugée à l'inscription et de nouveau à
 * chaque autorisation, pour qu'un hôte retiré de la liste ne serve plus.
 */
export const isRedirectAllowed = (value: string, policy: RedirectPolicy): boolean => {
  const url = parse(value)
  if (url === null) {
    return false
  }

  return isLoopbackHttp(url) || (url.protocol === 'https:' && policy.hosts.includes(url.hostname))
}

/**
 * L'adresse vers laquelle renvoyer le navigateur, ou `null` quand la demande ne correspond à aucune adresse inscrite.
 * La comparaison est exacte ; seule exception, une adresse de la boucle locale en `http` dont seul le port diffère
 * (RFC 8252, section 7.3) : l'adresse rendue est alors l'adresse inscrite avec le port demandé, jamais la chaîne reçue.
 */
export const matchRedirectUri = (
  requested: string,
  registered: readonly string[],
): string | null => {
  if (registered.includes(requested)) {
    return requested
  }
  const asked = parse(requested)
  if (asked === null || !isLoopbackHttp(asked) || requested.includes('#')) {
    return null
  }
  for (const candidate of registered) {
    const known = parse(candidate)
    if (
      known !== null &&
      isLoopbackHttp(known) &&
      known.hostname === asked.hostname &&
      known.pathname === asked.pathname &&
      known.search === asked.search
    ) {
      known.port = asked.port

      return known.href
    }
  }

  return null
}

/** L'hôte d'une adresse de retour, tel que l'écran de consentement le montre. */
export const redirectHostOf = (value: string): string => parse(value)?.host ?? ''

/** Vrai quand l'adresse de retour reste sur la machine de la personne. */
export const isLoopbackRedirect = (value: string): boolean => {
  const url = parse(value)

  return url !== null && isLoopbackHttp(url)
}
