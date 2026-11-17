/*
 * Les nœuds d'une page que Tiptap ne fournit pas : la mention, la référence de ticket et de page (en ligne,
 * atomiques), l'image d'une pièce jointe, l'encadré et le tableau. Seul le schéma est défini ici (types, attributs
 * et contenus) : le rendu et la saisie sont l'affaire de l'éditeur qui les enrichit.
 */

// -- Imports bibliothèques --
import { Node } from '@tiptap/core'
import type { Attributes } from '@tiptap/core'

/** Attributs sans valeur par défaut utile : ils valent `null` tant que l'éditeur ne les renseigne pas. */
const nullAttributes = (names: readonly string[]): Attributes =>
  Object.fromEntries(names.map((name) => [name, { default: null }]))

const referenceNode = (name: string, attributes: readonly string[]): Node =>
  Node.create({
    name,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: false,
    addAttributes: () => nullAttributes(attributes),
  })

export const mentionNode: Node = referenceNode('mention', ['userId', 'label'])
export const issueRefNode: Node = referenceNode('issueRef', ['key'])
export const pageRefNode: Node = referenceNode('pageRef', ['pageId'])

export const imageNode: Node = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => nullAttributes(['attachmentId', 'alt', 'width']),
})

export const calloutNode: Node = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes: () => ({ kind: { default: 'info' } }),
})

const cellAttributes = (): Attributes => ({
  colspan: { default: 1 },
  rowspan: { default: 1 },
  colwidth: { default: null },
})

export const tableNode: Node = Node.create({
  name: 'table',
  group: 'block',
  content: 'tableRow+',
  isolating: true,
})

export const tableRowNode: Node = Node.create({
  name: 'tableRow',
  content: '(tableCell | tableHeader)*',
})

export const tableHeaderNode: Node = Node.create({
  name: 'tableHeader',
  content: 'block+',
  isolating: true,
  addAttributes: cellAttributes,
})

export const tableCellNode: Node = Node.create({
  name: 'tableCell',
  content: 'block+',
  isolating: true,
  addAttributes: cellAttributes,
})
