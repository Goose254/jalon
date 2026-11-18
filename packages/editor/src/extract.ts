// -- Imports internes --
import type { PageAnyNode, PageDocument } from './page-types.js'
import { walk } from './walk.js'

/** Texte d'un nœud en ligne ; un saut de ligne dur devient `\n`, une mention `@libellé`. */
const inlineText = (node: PageAnyNode): string => {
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

/** Texte d'une ligne de tableau : les cellules côte à côte, séparées par une tabulation. */
const rowText = (node: PageAnyNode): string =>
  node.type === 'tableRow' ? node.content.map(blockText).join('\t') : ''

/** Texte d'un bloc : ses lignes en ligne, ou les textes de ses enfants, un par ligne. */
const blockText = (node: PageAnyNode): string => {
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
    case 'callout':
    case 'tableCell':
    case 'tableHeader':
    case 'doc':
      return (node.content as readonly PageAnyNode[])
        .map(blockText)
        .filter((line) => line !== '')
        .join('\n')
    case 'table':
      return node.content.map(rowText).join('\n')
    case 'image':
      return node.attrs.alt ?? ''
    default:
      return ''
  }
}

/** Le texte brut du document, pour la recherche et les notifications : un bloc par ligne, sans mise en forme. */
export const toPlainText = (document: PageDocument): string => blockText(document).trim()

/** Valeurs distinctes d'un attribut de nœud, dans l'ordre de première apparition. */
const collect = (document: PageDocument, pick: (node: PageAnyNode) => string | null): string[] => {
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
export const mentionedUserIds = (document: PageDocument): string[] =>
  collect(document, (node) => (node.type === 'mention' ? node.attrs.userId : null))

/** Clés des tickets cités, sans doublon. */
export const referencedIssueKeys = (document: PageDocument): string[] =>
  collect(document, (node) => (node.type === 'issueRef' ? node.attrs.key : null))

/** Identifiants des pages citées par une référence de page, sans doublon. */
export const referencedPageIds = (document: PageDocument): string[] =>
  collect(document, (node) => (node.type === 'pageRef' ? node.attrs.pageId : null))

/** Identifiants des pièces jointes affichées par une image, sans doublon. */
export const referencedAttachmentIds = (document: PageDocument): string[] =>
  collect(document, (node) => (node.type === 'image' ? node.attrs.attachmentId : null))
