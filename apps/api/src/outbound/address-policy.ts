/*
 * Politique d'adresse des appels sortants (GitLab, webhooks) : une adresse est saisie par un administrateur, mais elle ne
 * doit pas permettre de viser le réseau interne par accident. En production les adresses de boucle locale, de lien
 * local et privées sont refusées, sauf si l'environnement l'autorise.
 */

// -- Imports bibliothèques --
import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

type Range = readonly [address: string, prefix: number]

/** Adresses que seule la machine locale joint : réseau « ce réseau », boucle locale, lien local, non spécifiée. */
const LOCAL_V4: readonly Range[] = [
  ['0.0.0.0', 8],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
]
const LOCAL_V6: readonly Range[] = [
  ['::', 128],
  ['::1', 128],
  ['fe80::', 10],
]

/** S'y ajoutent les réseaux privés, partagés (CGNAT), de test, de documentation, de multidiffusion et réservés. */
const PRIVATE_V4: readonly Range[] = [
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]
const PRIVATE_V6: readonly Range[] = [
  ['::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['ff00::', 8],
]

const listOf = (...groups: [readonly Range[], 'ipv4' | 'ipv6'][]): BlockList => {
  const list = new BlockList()
  for (const [ranges, family] of groups) {
    for (const [address, prefix] of ranges) {
      list.addSubnet(address, prefix, family)
    }
  }

  return list
}

const LOCAL_ONLY = listOf([LOCAL_V4, 'ipv4'], [LOCAL_V6, 'ipv6'])
const INTERNAL = listOf(
  [[...LOCAL_V4, ...PRIVATE_V4], 'ipv4'],
  [[...LOCAL_V6, ...PRIVATE_V6], 'ipv6'],
)

/** Les huit groupes de 16 bits d'une adresse IPv6 littérale (forme compressée et queue pointée comprises). */
const groupsOfV6 = (address: string): number[] | null => {
  let text = address.toLowerCase()
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text)?.[1]
  if (dotted !== undefined) {
    const [a = 0, b = 0, c = 0, d = 0] = dotted.split('.').map(Number)
    text = `${text.slice(0, -dotted.length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head = '', tail, extra] = text.split('::')
  if (extra !== undefined) {
    return null
  }
  const parse = (part: string): number[] =>
    part === '' ? [] : part.split(':').map((group) => Number.parseInt(group, 16))
  const front = parse(head)
  const back = tail === undefined ? [] : parse(tail)
  const fill = tail === undefined ? 0 : 8 - front.length - back.length
  const groups = [...front, ...Array<number>(Math.max(fill, 0)).fill(0), ...back]

  return groups.length === 8 && groups.every((group) => group >= 0 && group <= 0xffff)
    ? groups
    : null
}

const dottedOf = (high: number, low: number): string =>
  `${high >> 8}.${high & 0xff}.${low >> 8}.${low & 0xff}`

/** L'adresse IPv4 qu'une adresse IPv6 enveloppe (IPv4 mappée, NAT64, 6to4), ou `null` quand elle n'en enveloppe pas. */
const embeddedV4 = (groups: readonly number[]): string | null => {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = groups
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return dottedOf(g6, g7)
  }
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return dottedOf(g6, g7)
  }
  if (g0 === 0x2002) {
    return dottedOf(g1, g2)
  }

  return null
}

/** Ce qu'on sait d'une adresse IP littérale : sa famille, son texte, l'IPv4 qu'elle enveloppe, et si elle est illisible. */
type Literal = { family: 'ipv4' | 'ipv6'; text: string; v4: string | null; malformed: boolean }

/**
 * Ramène un hôte à une adresse IP littérale, ou `null` pour un nom. Les écritures décimale, octale et hexadécimale
 * d'une adresse IPv4 sont ramenées à la forme pointée par l'analyseur d'URL, comme le fait toute requête.
 */
const parseLiteral = (host: string): Literal | null => {
  let bare = host.replace(/^\[|\]$/g, '')
  if (isIP(bare) === 0) {
    try {
      bare = new URL(`http://${host}`).hostname.replace(/^\[|\]$/g, '')
    } catch {
      return null
    }
  }
  const family = isIP(bare)
  if (family === 4) {
    return { family: 'ipv4', text: bare, v4: bare, malformed: false }
  }
  if (family !== 6) {
    return null
  }
  const groups = groupsOfV6(bare)

  return {
    family: 'ipv6',
    text: bare,
    v4: groups === null ? null : embeddedV4(groups),
    malformed: groups === null,
  }
}

const matches = (list: BlockList, address: string): boolean => {
  const literal = parseLiteral(address)
  if (literal === null) {
    return false
  }
  if (literal.malformed) {
    return true
  }

  return (
    list.check(literal.text, literal.family) ||
    (literal.v4 !== null && list.check(literal.v4, 'ipv4'))
  )
}

/**
 * Vrai quand l'adresse IP littérale est interne : boucle locale, lien local, privée, partagée, de test, de
 * documentation, de multidiffusion, réservée, ou une adresse IPv6 qui en enveloppe une. Faux pour tout ce qui n'est
 * pas une adresse IP.
 */
export const isInternalAddress = (address: string): boolean => matches(INTERNAL, address)

/**
 * Vrai pour un hôte que seule la machine locale joint : `localhost`, boucle locale, lien local ou adresse non
 * spécifiée. Un réseau privé n'en fait pas partie : une autre machine du même réseau peut le joindre.
 */
export const isLocalOnlyHost = (hostname: string): boolean => {
  const bare = hostname
    .replace(/^\[|\]$/g, '')
    .toLowerCase()
    .replace(/\.$/, '')

  return bare === 'localhost' || bare.endsWith('.localhost') || matches(LOCAL_ONLY, bare)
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
    (isLocalOnlyHost(url.hostname) || isInternalAddress(url.hostname))
  ) {
    throw new AddressRefusal('private_network')
  }

  return url
}

/**
 * Contrôle un hôte avant tout envoi : une adresse IP littérale est jugée telle quelle, un nom est résolu et chacune de ses
 * adresses est jugée. Une résolution qui échoue refuse (l'hôte n'est pas joint sur une adresse inconnue).
 */
export const checkResolvedHost = async (hostname: string, policy: AddressPolicy): Promise<void> => {
  if (policy.allowPrivateNetworks) {
    return
  }
  if (isLocalOnlyHost(hostname)) {
    throw new AddressRefusal('private_network')
  }
  if (parseLiteral(hostname) !== null) {
    if (isInternalAddress(hostname)) {
      throw new AddressRefusal('private_network')
    }

    return
  }
  let addresses: { address: string }[]
  try {
    addresses = await lookup(hostname, { all: true })
  } catch {
    throw new AddressRefusal('invalid_address')
  }
  if (addresses.some(({ address }) => isInternalAddress(address))) {
    throw new AddressRefusal('private_network')
  }
}
