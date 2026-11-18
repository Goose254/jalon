/*
 * Lecture du format de stockage de Confluence (XHTML à éléments `ac:` et `ri:`) avec htmlparser2, puis recopie dans un
 * arbre minimal : l'analyse n'est jamais faite à la main. Les noms et les attributs gardent leur casse et leur préfixe ;
 * les sections CDATA et les entités HTML sont décodées en texte.
 */

// -- Imports bibliothèques --
import { parseDocument } from 'htmlparser2'

/** Un élément, avec ses attributs et ses enfants. */
export type XElement = {
  kind: 'element'
  name: string
  attrs: Readonly<Record<string, string>>
  children: XNode[]
}

export type XText = { kind: 'text'; text: string }

export type XNode = XElement | XText

/** Profondeur au-delà de laquelle un élément est réduit à son texte : la conversion récursive reste bornée. */
export const TREE_MAX_DEPTH = 40

/** Un nœud du DOM de htmlparser2 vu par ses seuls champs utiles ; `type` vaut `text`, `cdata`, `tag`, `script`, `style`... */
type Dom = {
  type: string
  data?: string
  name?: string
  attribs?: Record<string, string>
  children?: Dom[]
}

const ELEMENT_TYPES = new Set(['tag', 'script', 'style'])

/** Le texte d'un nœud et de tout ce qu'il contient, sans récursion. */
const flatText = (root: Dom): string => {
  const parts: string[] = []
  const stack: Dom[] = [root]
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node.type === 'text') {
      parts.push(node.data ?? '')
    } else if (node.type === 'cdata' || ELEMENT_TYPES.has(node.type)) {
      stack.push(...[...(node.children ?? [])].reverse())
    }
  }

  return parts.join('')
}

const copy = (node: Dom, depth: number): XNode | null => {
  if (node.type === 'text') {
    return { kind: 'text', text: node.data ?? '' }
  }
  if (node.type === 'cdata') {
    return { kind: 'text', text: flatText(node) }
  }
  if (!ELEMENT_TYPES.has(node.type)) {
    return null
  }
  if (depth >= TREE_MAX_DEPTH) {
    return { kind: 'text', text: flatText(node) }
  }

  return {
    kind: 'element',
    name: node.name ?? '',
    attrs: { ...node.attribs },
    children: (node.children ?? []).flatMap((child) => copy(child, depth + 1) ?? []),
  }
}

/** Le contenu d'un corps de page, en nœuds ; une entrée vide donne une liste vide. */
export const parseStorage = (source: string): XNode[] =>
  parseDocument(source, {
    lowerCaseTags: false,
    lowerCaseAttributeNames: false,
    recognizeCDATA: true,
    recognizeSelfClosing: true,
  }).children.flatMap((child) => copy(child as unknown as Dom, 0) ?? [])

/** Le texte d'un nœud et de ses descendants. */
export const textOf = (node: XNode): string =>
  node.kind === 'text' ? node.text : node.children.map(textOf).join('')

export const isElement = (node: XNode, ...names: string[]): node is XElement =>
  node.kind === 'element' && (names.length === 0 || names.includes(node.name))

/** Les enfants éléments d'un élément, avec ce nom. */
export const childrenNamed = (parent: XElement, name: string): XElement[] =>
  parent.children.filter((child): child is XElement => isElement(child, name))

export const childNamed = (parent: XElement, name: string): XElement | null =>
  childrenNamed(parent, name)[0] ?? null
