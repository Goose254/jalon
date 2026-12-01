/*
 * Le texte en ligne d'un document Markdown : marques, liens sûrs, sauts de ligne et références de tickets. Tout ce que
 * le document ne sait pas porter (HTML, images, liens dangereux) reste du texte brut, jamais du balisage.
 */

// -- Imports bibliothèques --
import type { Token, Tokens } from 'marked'

// -- Imports internes --
import { MARKS_MAX } from './limits.js'
import { isSafeHref } from './link.js'
import type { PageInlineNode } from './page-types.js'
import type { Mark, TextNode } from './types.js'

export type InlineContext = {
  /** Clés de tickets que l'appelant peut lire : seules celles-ci deviennent des références. */
  issueKeys: ReadonlySet<string>
}

/** Une clé de ticket dans un texte ; la clé de projet fait de 2 à 10 caractères. */
const ISSUE_KEY_IN_TEXT = /(?<![A-Za-z0-9_-])[A-Z][A-Z0-9]{1,9}-[1-9][0-9]{0,8}(?![A-Za-z0-9_-])/g

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
}

const decode = (text: string): string =>
  text.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e] ?? e)

/** Les clés de tickets qui figurent dans le texte, sans doublon, au plus `limit` : l'appelant les résout une à une. */
export const candidateIssueKeys = (markdown: string, limit = 50): string[] =>
  [...new Set(markdown.match(ISSUE_KEY_IN_TEXT) ?? [])].slice(0, limit)

const withMark = (marks: readonly Mark[], mark: Mark): Mark[] =>
  marks.some((existing) => existing.type === mark.type) || marks.length >= MARKS_MAX
    ? [...marks]
    : [...marks, mark]

const textNode = (text: string, marks: readonly Mark[]): TextNode => ({
  type: 'text',
  text,
  ...(marks.length > 0 ? { marks: [...marks] } : {}),
})

/** Découpe un texte brut : les clés connues deviennent des références, le reste des nœuds de texte. */
const splitKeys = (
  text: string,
  marks: readonly Mark[],
  context: InlineContext,
): PageInlineNode[] => {
  if (text === '') {
    return []
  }
  const nodes: PageInlineNode[] = []
  let from = 0
  for (const match of text.matchAll(ISSUE_KEY_IN_TEXT)) {
    if (!context.issueKeys.has(match[0])) {
      continue
    }
    if (match.index > from) {
      nodes.push(textNode(text.slice(from, match.index), marks))
    }
    nodes.push({ type: 'issueRef', attrs: { key: match[0] } })
    from = match.index + match[0].length
  }
  if (from < text.length) {
    nodes.push(textNode(text.slice(from), marks))
  }

  return nodes
}

/** Fusionne les textes voisins qui portent les mêmes marques. */
const merge = (nodes: readonly PageInlineNode[]): PageInlineNode[] => {
  const merged: PageInlineNode[] = []
  for (const node of nodes) {
    const last = merged.at(-1)
    if (
      node.type === 'text' &&
      last?.type === 'text' &&
      JSON.stringify(last.marks ?? []) === JSON.stringify(node.marks ?? [])
    ) {
      merged[merged.length - 1] = { ...last, text: last.text + node.text }
    } else {
      merged.push(node)
    }
  }

  return merged
}

const convert = (
  tokens: readonly Token[] | undefined,
  marks: readonly Mark[],
  context: InlineContext,
): PageInlineNode[] =>
  (tokens ?? []).flatMap((token): PageInlineNode[] => {
    switch (token.type) {
      case 'strong':
        return convert((token as Tokens.Strong).tokens, withMark(marks, { type: 'bold' }), context)
      case 'em':
        return convert((token as Tokens.Em).tokens, withMark(marks, { type: 'italic' }), context)
      case 'del':
        return convert((token as Tokens.Del).tokens, withMark(marks, { type: 'strike' }), context)
      case 'codespan':
        return [
          textNode(decode((token as Tokens.Codespan).text), withMark(marks, { type: 'code' })),
        ]
      case 'link': {
        const link = token as Tokens.Link
        const next = isSafeHref(link.href)
          ? withMark(marks, { type: 'link', attrs: { href: link.href } })
          : marks

        return convert(link.tokens, next, context)
      }
      case 'image': {
        const image = token as Tokens.Image
        const label = decode(image.text) === '' ? image.href : decode(image.text)
        const next = isSafeHref(image.href)
          ? withMark(marks, { type: 'link', attrs: { href: image.href } })
          : marks

        return [textNode(label, next)]
      }
      case 'br':
        return [{ type: 'hardBreak' }]
      case 'html': {
        const raw = (token as Tokens.HTML).text

        // L'export écrit les sauts d'une cellule de tableau en `<br>`.
        return /^<br\s*\/?>$/i.test(raw) ? [{ type: 'hardBreak' }] : [textNode(raw, marks)]
      }
      case 'text':
      case 'escape': {
        const text = token as Tokens.Text
        if (text.tokens !== undefined) {
          return convert(text.tokens, marks, context)
        }
        const value = token.type === 'escape' ? text.text : decode(text.text)

        // Ni dans un code ni dans un lien : une référence n'y porterait pas ses marques.
        return marks.some((mark) => mark.type === 'code' || mark.type === 'link')
          ? value === ''
            ? []
            : [textNode(value, marks)]
          : splitKeys(value, marks, context)
      }
      default:
        return 'text' in token && typeof token.text === 'string'
          ? [textNode(token.text, marks)]
          : []
    }
  })

/** Les nœuds en ligne que décrivent les jetons en ligne de marked. */
export const inlineNodes = (
  tokens: readonly Token[] | undefined,
  context: InlineContext,
): PageInlineNode[] => merge(convert(tokens, [], context))
