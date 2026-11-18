/*
 * Conversion d'un corps de page Confluence (format de stockage) vers le document de page. Le résultat passe toujours
 * `parsePageDocument` : un document que le validateur refuse est remplacé par son texte seul, et la page est signalée.
 * Les références de ticket sont posées pour toute clé bien formée, puis réglées une fois les clés connues de Jalon.
 */

// -- Imports bibliothèques --
import { parsePageDocument, referencedIssueKeys, toPlainText } from '@jalon/editor'
import type { PageBlockNode, PageDocument } from '@jalon/editor'

// -- Imports internes --
import { withBlocks } from './storage-blocks.js'
import { accountIdsIn } from './storage-inline.js'
import { parseStorage } from './storage-tree.js'
import type { XNode } from './storage-tree.js'
import type { BaseContext } from './storage-types.js'

/** Dernière ligne d'un contenu raccourci. */
export const TRUNCATION_NOTE =
  "[Contenu tronqué à l'import : le texte d'origine dépassait la taille permise.]"

/** Longueur maximale du texte gardé quand seul le texte brut tient dans les bornes. */
const FLAT_TEXT_MAX = 200_000

/** Un corps converti : ses blocs, avant la pose des étiquettes et le contrôle du document. */
export type ConvertedBody = { blocks: PageBlockNode[]; issueKeys: string[] }

/** Ce qu'a donné la mise au gabarit : le document et ce qu'il a fallu perdre pour qu'il soit valide. */
export type FittedDocument = { document: PageDocument; flag: 'plain-text' | 'truncated' | null }

/** Les comptes cités par un corps : leurs noms sont demandés avant la conversion. */
export const accountsOf = (tree: XNode[]): string[] => accountIdsIn(tree)

export { parseStorage }

type Loose = { type: string; text?: string; attrs?: { key?: string }; content?: Loose[] }

/**
 * Remplace par leur clé en texte les références de ticket dont la clé n'est pas dans `known` ; rend leur nombre. Les
 * blocs sont ceux que la conversion vient de produire : ils sont modifiés sur place.
 */
export const settleIssueRefs = (blocks: PageBlockNode[], known: ReadonlySet<string>): number => {
  let replaced = 0
  const visit = (nodes: Loose[]): void => {
    nodes.forEach((node, index) => {
      if (node.type === 'issueRef' && !known.has(node.attrs?.key ?? '')) {
        nodes[index] = { type: 'text', text: node.attrs?.key ?? '' }
        replaced += 1
      } else if (node.content !== undefined) {
        visit(node.content)
      }
    })
  }
  visit(blocks as unknown as Loose[])

  return replaced
}

/** Convertit un corps analysé en blocs. */
export const toBlocks = (tree: XNode[], base: BaseContext): ConvertedBody => {
  const blocks = withBlocks(base).blocks(tree)

  return {
    blocks,
    issueKeys: referencedIssueKeys({ type: 'doc', content: blocks }),
  }
}

const paragraphs = (text: string): PageBlockNode[] =>
  text
    .split('\n')
    .map((line): PageBlockNode =>
      line === ''
        ? { type: 'paragraph' }
        : { type: 'paragraph', content: [{ type: 'text', text: line }] },
    )

const noteBlock: PageBlockNode = {
  type: 'paragraph',
  content: [{ type: 'text', text: TRUNCATION_NOTE }],
}

const fits = (blocks: PageBlockNode[]): boolean =>
  parsePageDocument({ type: 'doc', content: blocks }).ok

/** Plus grand préfixe de `blocks` qui tient avec la note finale ; la taille croît avec le préfixe, une dichotomie suffit. */
const longestPrefix = (blocks: PageBlockNode[]): number => {
  let low = 0
  let high = blocks.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (fits([...blocks.slice(0, middle), noteBlock])) {
      low = middle
    } else {
      high = middle - 1
    }
  }

  return low
}

/**
 * Assemble les blocs en un document que le validateur accepte, toujours. Refusé : le texte brut seul est gardé, coupé
 * à une frontière de ligne avec une note finale quand il est encore trop gros.
 */
export const fitDocument = (blocks: PageBlockNode[]): FittedDocument => {
  const whole: PageDocument = {
    type: 'doc',
    content: blocks.length > 0 ? blocks : [{ type: 'paragraph' }],
  }
  if (parsePageDocument(whole).ok) {
    return { document: whole, flag: null }
  }
  const text = toPlainText(whole)
  const flat = paragraphs(text.slice(0, FLAT_TEXT_MAX))
  if (text.length <= FLAT_TEXT_MAX && fits(flat)) {
    return { document: { type: 'doc', content: flat }, flag: 'plain-text' }
  }
  const keep = longestPrefix(flat)

  return {
    document: { type: 'doc', content: [...flat.slice(0, keep), noteBlock] },
    flag: 'truncated',
  }
}

/** La ligne des étiquettes d'une page, en dernier paragraphe. */
export const labelsBlock = (labels: readonly string[]): PageBlockNode[] =>
  labels.length === 0
    ? []
    : [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: `Étiquettes : ${labels.join(', ')}` }],
        },
      ]
