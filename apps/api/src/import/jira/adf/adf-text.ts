// -- Imports internes --
import { asNode, attrsOf, childrenOf, typeOf } from './adf-types.js'
import type { AdfNode } from './adf-types.js'

/** Types de nœuds qui vivent dans une ligne de texte. */
export const INLINE_TYPES: ReadonlySet<string> = new Set([
  'text',
  'hardBreak',
  'mention',
  'emoji',
  'date',
  'status',
  'inlineCard',
  'mediaInline',
])

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Jour `AAAA-MM-JJ` d'un nœud date (horodatage en millisecondes, en texte), ou le texte brut s'il est illisible. */
const dateText = (stamp: unknown): string => {
  const millis = Number(stamp)
  const date = Number.isFinite(millis) ? new Date(millis) : null

  return date !== null && !Number.isNaN(date.getTime())
    ? date.toISOString().slice(0, 10)
    : str(stamp)
}

/** Texte d'une feuille ADF qui n'est pas un texte : mention, émoji, date, statut, carte, média. */
const leafText = (type: string, attrs: Record<string, unknown>): string => {
  switch (type) {
    case 'mention':
    case 'status':
      return str(attrs['text'])
    case 'emoji':
      return str(attrs['text']) || str(attrs['shortName'])
    case 'date':
      return dateText(attrs['timestamp'])
    case 'inlineCard':
    case 'blockCard':
    case 'embedCard':
      return str(attrs['url'])
    case 'media':
    case 'mediaInline':
      return str(attrs['__fileName']) || str(attrs['alt'])
    default:
      // Un nœud inconnu qui porte son texte en attribut (macro, zone libre).
      return str(attrs['text'])
  }
}

/** Le texte d'un nœud et de tout ce qu'il contient ; les blocs voisins sont séparés par une ligne. */
export const textOf = (node: AdfNode): string => {
  const type = typeOf(node)
  if (type === 'text') {
    return str(node.text)
  }
  if (type === 'hardBreak') {
    return '\n'
  }
  const own = leafText(type, attrsOf(node))
  const children = childrenOf(node).flatMap((child) => {
    const inner = asNode(child)

    return inner === null ? [] : [{ type: typeOf(inner), text: textOf(inner) }]
  })
  const inline = children.every((child) => INLINE_TYPES.has(child.type))
  const nested = children
    .map((child) => child.text)
    .filter((text) => text !== '')
    .join(inline ? '' : '\n')

  return own === '' ? nested : own
}

/** Le texte d'un nœud sur une seule ligne (cellule de tableau). */
export const lineOf = (node: AdfNode): string =>
  textOf(node)
    .replace(/\s*\n\s*/g, ' ')
    .trim()
