/*
 * Ce que la conversion du format de stockage a besoin de savoir de l'import en cours, et les petits outils de texte
 * et de marques qu'elle partage.
 */

// -- Imports bibliothèques --
import { MARKS_MAX } from '@jalon/editor'
import type { Mark, PageBlockNode, PageInlineNode } from '@jalon/editor'

// -- Imports internes --
import type { XNode } from './storage-tree.js'
import type { Findings } from '../../jira/findings.js'

/** Compte des éléments sans équivalent, par nom de macro ou d'élément. */
export type Tally = Record<string, number>

/** Les données de l'import dont la conversion se sert : personnes, pages importées et images de la page. */
export type BaseContext = {
  /** Origine du site Confluence : ses adresses `/wiki/spaces/...` et `/browse/CLE-1` sont reconnues. */
  siteOrigin: string
  /** Clé de l'espace de la page, pour les liens qui n'en donnent pas. */
  spaceKey: string
  /** L'utilisateur Jalon relié à un compte Atlassian, ou `null`. */
  userOf: (accountId: string) => string | null
  /** Le nom d'affichage d'un compte, vide quand il est inconnu. */
  nameOf: (accountId: string) => string
  /** L'identifiant Jalon d'une page importée, par identifiant Confluence ou par espace et titre ; sinon `null`. */
  pageById: (confluenceId: string) => string | null
  pageByTitle: (spaceKey: string, title: string) => string | null
  /** L'identifiant Jalon de l'image rangée pour ce nom de fichier parmi les pièces jointes de la page, ou `null`. */
  imageNamed: (fileName: string) => string | null
  /** Éléments et macros gardés en texte, par nom. */
  tally: Tally
  /** Autres constats (tableaux aplatis, images perdues...), par libellé. */
  notes: Findings
}

/** Le contexte complet : les données et la conversion récursive d'une liste de nœuds en blocs. */
export type ConvertContext = BaseContext & { blocks: (nodes: XNode[]) => PageBlockNode[] }

/** Où la conversion dépose ce qu'elle produit : du texte en ligne, ou un bloc (qui clôt le paragraphe en cours). */
export type Sink = {
  inline: (node: PageInlineNode) => void
  block: (node: PageBlockNode) => void
}

export const count = (tally: Tally, name: string): void => {
  tally[name] = (tally[name] ?? 0) + 1
}

/** Les marques avec celle-ci en plus, sans doublon de type et dans la limite permise. */
export const withMark = (marks: readonly Mark[], mark: Mark): Mark[] =>
  marks.some((known) => known.type === mark.type) || marks.length >= MARKS_MAX
    ? [...marks]
    : [...marks, mark]

/** Un texte en ligne : les blancs (espace insécable compris) se réduisent à un espace. */
export const collapse = (text: string): string => text.split(/\s+/).join(' ')

/** Un texte avec ses marques, ou rien quand il est vide. */
export const textNode = (text: string, marks: readonly Mark[]): PageInlineNode[] =>
  text === '' ? [] : [{ type: 'text', text, ...(marks.length > 0 ? { marks: [...marks] } : {}) }]

const sameMarks = (a: PageInlineNode, b: PageInlineNode): boolean =>
  a.type === 'text' &&
  b.type === 'text' &&
  JSON.stringify(a.marks ?? []) === JSON.stringify(b.marks ?? [])

/**
 * Les nœuds d'un paragraphe mis au net : textes voisins de mêmes marques fusionnés, espaces doubles réduits,
 * blancs de tête et de queue retirés, textes vides écartés.
 */
export const tidy = (nodes: readonly PageInlineNode[]): PageInlineNode[] => {
  const merged: PageInlineNode[] = []
  for (const node of nodes) {
    const last = merged.at(-1)
    if (node.type === 'text' && last?.type === 'text' && sameMarks(last, node)) {
      const joined =
        last.text.endsWith(' ') && node.text.startsWith(' ') ? node.text.slice(1) : node.text
      merged[merged.length - 1] = { ...last, text: last.text + joined }
    } else {
      merged.push(node)
    }
  }
  const first = merged[0]
  if (first?.type === 'text') {
    merged[0] = { ...first, text: first.text.trimStart() }
  }
  const last = merged.at(-1)
  if (last?.type === 'text') {
    merged[merged.length - 1] = { ...last, text: last.text.trimEnd() }
  }

  return merged.filter((node) => node.type !== 'text' || node.text !== '')
}
