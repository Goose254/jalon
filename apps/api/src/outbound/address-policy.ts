/*
 * Politique d'adresse des appels sortants (GitLab, webhooks) : une adresse est saisie par un administrateur, mais elle ne
 * doit pas permettre de viser le réseau interne par accident. En production les adresses de boucle locale, de lien
 * local et privées sont refusées, sauf si l'environnement l'autorise.
 */

// -- Imports bibliothèques --
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i

/** Vrai pour une adresse IPv4 de boucle locale, de lien local, privée, partagée (CGNAT) ou non routable. */
const isInternalV4 = (address: string): boolean => {
  const [a = 0, b = 0] = address.split('.').map(Number)

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

const isInternalV6 = (address: string): boolean => {
  const lower = address.toLowerCase()
  const mapped = MAPPED_IPV4.exec(lower)?.[1]
  if (mapped !== undefined) {
    return isInternalV4(mapped)
  }

  return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower)
}

/** Vrai quand l'adresse IP (littérale) est interne ; faux pour tout ce qui n'est pas une adresse IP. */
export const isInternalAddress = (address: string): boolean => {
  const bare = address.replace(/^\[|\]$/g, '')
  const family = isIP(bare)
  if (family === 4) {
    return isInternalV4(bare)
  }

  return family === 6 && isInternalV6(bare)
}

export type AddressPolicy = {
  /** Vrai quand `NODE_ENV` vaut `production` : le HTTPS est alors exigé. */
  requireHttps: boolean
  allowPrivateNetworks: boolean
}

/** Refus d'une adresse : le motif est un code court, sûr à renvoyer à l'administrateur. */
export class AddressRefusal extends Error {
  constructor(readonly code: 'https_required' | 'private_network' | 'invalid_address') {
    super(code)
    this.name = 'AddressRefusal'
  }
}

/**
 * Contrôle d'une adresse saisie : HTTP(S) sans identifiants ni fragment, HTTPS en production, hôte interne selon la
 * politique. La chaîne de requête est refusée sauf demande contraire (`allowQuery`).
 */
export const checkAddress = (
  raw: string,
  policy: AddressPolicy,
  options: { allowQuery?: boolean } = {},
): URL => {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new AddressRefusal('invalid_address')
  }
  if (
    (url.protocol !== 'https:' && url.protocol !== 'http:') ||
    url.username !== '' ||
    url.password !== '' ||
    (url.search !== '' && options.allowQuery !== true) ||
    url.hash !== ''
  ) {
    throw new AddressRefusal('invalid_address')
  }
  if (policy.requireHttps && url.protocol !== 'https:') {
    throw new AddressRefusal('https_required')
  }
  if (
    !policy.allowPrivateNetworks &&
    (url.hostname === 'localhost' ||
      url.hostname.endsWith('.localhost') ||
      isInternalAddress(url.hostname))
  ) {
    throw new AddressRefusal('private_network')
  }

  return url
}

/** Résout le nom d'hôte et refuse l'adresse si l'une de ses adresses IP est interne (hors autorisation). */
export const checkResolvedHost = async (hostname: string, policy: AddressPolicy): Promise<void> => {
  if (policy.allowPrivateNetworks || isIP(hostname.replace(/^\[|\]$/g, '')) !== 0) {
    return
  }
  let addresses: { address: string }[]
  try {
    addresses = await lookup(hostname, { all: true })
  } catch {
    return
  }
  if (addresses.some(({ address }) => isInternalAddress(address))) {
    throw new AddressRefusal('private_network')
  }
}
