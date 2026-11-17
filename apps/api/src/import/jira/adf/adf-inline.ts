// -- Imports bibliothèques --
import { isSafeHref } from '@jalon/editor'
import type { InlineNode, Mark } from '@jalon/editor'
import { parseIssueKey } from '@jalon/shared'

// -- Imports internes --
import { textOf } from './adf-text.js'
import { asNode, attrsOf, childrenOf, count, typeOf } from './adf-types.js'
import type { AdfContext, AdfNode, Tally } from './adf-types.js'

const LABEL_MAX = 200

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Marques ADF reconnues ; les autres (soulignement, couleur, indice, exposant...) sont abandonnées, le texte reste. */
const toMarks = (raw: unknown): Mark[] => {
  const marks = new Map<string, Mark>()
  for (const value of Array.isArray(raw) ? (raw as unknown[]) : []) {
    const mark = asNode(value)
    const type = mark === null ? '' : typeOf(mark)
    if (mark === null || marks.has(type)) {
      continue
    }
    if (type === 'strong') {
      marks.set(type, { type: 'bold' })
    } else if (type === 'em') {
      marks.set(type, { type: 'italic' })
    } else if (type === 'strike' || type === 'code') {
      marks.set(type, { type })
    } else if (type === 'link' && isSafeHref(attrsOf(mark)['href'])) {
      marks.set(type, { type: 'link', attrs: { href: str(attrsOf(mark)['href']) } })
    }
  }

  return [...marks.values()]
}

const plain = (text: string, marks: Mark[] = []): InlineNode[] =>
  text === '' ? [] : [{ type: 'text', text, ...(marks.length > 0 ? { marks } : {}) }]

/** Le ticket qu'une adresse `/browse/CLE-12` du site désigne, quand son projet est importé. */
const issueKeyOf = (address: string, context: AdfContext): string | null => {
  try {
    const url = new URL(address)
    const key = /^\/browse\/([A-Z][A-Z0-9_]*-\d+)$/.exec(url.pathname)?.[1]
    const parsed = key === undefined ? null : parseIssueKey(key)

    return url.origin === context.siteOrigin &&
      parsed !== null &&
      context.projectKeys.has(parsed.projectKey)
      ? (key ?? null)
      : null
  } catch {
    return null
  }
}

/** Une carte (en ligne ou en bloc) : une référence de ticket pour un ticket importé, sinon l'adresse en lien. */
export const cardInline = (node: AdfNode, context: AdfContext): InlineNode[] => {
  const attrs = attrsOf(node)
  const data =
    typeof attrs['data'] === 'object' && attrs['data'] !== null
      ? (attrs['data'] as Record<string, unknown>)
      : {}
  const address = str(attrs['url']) || str(data['url'])
  const key = issueKeyOf(address, context)
  if (key !== null) {
    return [{ type: 'issueRef', attrs: { key } }]
  }

  return plain(address, isSafeHref(address) ? [{ type: 'link', attrs: { href: address } }] : [])
}

/** La ligne « fichier joint » d'un média : le nom quand ADF le porte. */
export const mediaLine = (node: AdfNode): string => {
  const name = textOf(node).trim()

  return `[Fichier joint : ${name === '' ? 'sans nom' : name}]`
}

/** Un nœud ADF en ligne vers des nœuds en ligne de Jalon. Un type inconnu devient son texte et est compté. */
export const toInline = (node: AdfNode, context: AdfContext, tally: Tally): InlineNode[] => {
  const type = typeOf(node)
  const attrs = attrsOf(node)
  switch (type) {
    case 'text':
      return plain(str(node.text), toMarks(node.marks))
    case 'hardBreak':
      return [{ type: 'hardBreak' }]
    case 'mention': {
      const mapped = context.mapUser(str(attrs['id']))
      const label = str(attrs['text']).replace(/^@/, '').slice(0, LABEL_MAX)
      if (mapped === null || label === '') {
        return plain(textOf(node))
      }

      return [{ type: 'mention', attrs: { userId: mapped.userId, label } }]
    }
    case 'emoji':
    case 'date':
    case 'status':
      return plain(textOf(node))
    case 'inlineCard':
      return cardInline(node, context)
    case 'mediaInline':
      return plain(mediaLine(node))
    default:
      count(tally, type)

      return plain(textOf(node))
  }
}

/** Les nœuds en ligne d'une liste de contenu ADF. */
export const inlineContent = (raw: unknown[], context: AdfContext, tally: Tally): InlineNode[] =>
  raw.flatMap((value) => {
    const node = asNode(value)

    return node === null ? [] : toInline(node, context, tally)
  })

export const inlineOf = (node: AdfNode, context: AdfContext, tally: Tally): InlineNode[] =>
  inlineContent(childrenOf(node), context, tally)
