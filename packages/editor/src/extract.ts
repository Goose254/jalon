// -- Imports internes --
import type { AnyNode, Document } from './types.js'
import { walk } from './walk.js'

/** Texte d'un nœud en ligne ; un saut de ligne dur devient `\n`, une mention `@libellé`. */
const inlineText = (node: AnyNode): string => {
  switch (node.type) {
    case 'text':
      return node.text
    case 'hardBreak':
      return '\n'
    case 'mention':
      return `@${node.attrs.label}`
    case 'issueRef':
      return node.attrs.key
    default:
      return ''
  }
}

/** Texte d'un bloc : ses lignes en ligne, ou les textes de ses enfants, un par ligne. */
const blockText = (node: AnyNode): string => {
  switch (node.type) {
    case 'paragraph':
    case 'heading':
    case 'codeBlock':
      return (node.content ?? []).map(inlineText).join('')
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
    case 'blockquote':
    case 'listItem':
    case 'taskItem':
    case 'doc':
      return (node.content as readonly AnyNode[])
        .map(blockText)
        .filter((line) => line !== '')
        .join('\n')
    default:
      return ''
  }
}

/** Le texte brut du document, pour la recherche et les notifications : un bloc par ligne, sans mise en forme. */
export const toPlainText = (document: Document): string => blockText(document).trim()

/** Valeurs distinctes d'un attribut de nœud, dans l'ordre de première apparition. */
const collect = (document: Document, pick: (node: AnyNode) => string | null): string[] => {
  const found = new Set<string>()
  walk(document, (node) => {
    const value = pick(node)
    if (value !== null) {
      found.add(value)
    }
  })

  return [...found]
}

/** Identifiants des comptes mentionnés, sans doublon. */
export const mentionedUserIds = (document: Document): string[] =>
  collect(document, (node) => (node.type === 'mention' ? node.attrs.userId : null))

/** Clés des tickets cités, sans doublon. */
export const referencedIssueKeys = (document: Document): string[] =>
  collect(document, (node) => (node.type === 'issueRef' ? node.attrs.key : null))
