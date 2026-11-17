// -- Imports bibliothèques --
import { parseDocument, toPlainText } from '@jalon/editor'
import type { BlockNode, Document } from '@jalon/editor'

/** Dernière ligne d'un contenu raccourci. */
export const TRUNCATION_NOTE =
  "[Contenu tronqué à l'import : le texte d'origine dépassait la taille permise.]"

const FLAT_TEXT_MAX = 20_000

const noteBlock: BlockNode = {
  type: 'paragraph',
  content: [{ type: 'text', text: TRUNCATION_NOTE }],
}

const fits = (blocks: BlockNode[]): boolean => parseDocument({ type: 'doc', content: blocks }).ok

/** Plus grand préfixe de `blocks` qui tient avec la note finale ; la taille croît avec le préfixe, donc une dichotomie suffit. */
const longestPrefix = (blocks: BlockNode[]): number => {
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

/** Le texte brut des blocs, un paragraphe par ligne, borné : le repli quand la structure elle-même ne passe pas. */
const flattened = (blocks: BlockNode[]): BlockNode[] =>
  toPlainText({ type: 'doc', content: blocks })
    .slice(0, FLAT_TEXT_MAX)
    .split('\n')
    .map((line): BlockNode =>
      line === ''
        ? { type: 'paragraph' }
        : { type: 'paragraph', content: [{ type: 'text', text: line }] },
    )

/**
 * Assemble les blocs en un document que `parseDocument` accepte, toujours. Trop gros : il est coupé à une frontière de
 * bloc avec une note finale. Trop profond ou refusé pour une autre raison : le texte seul est gardé.
 */
export const buildDocument = (blocks: BlockNode[]): { document: Document; truncated: boolean } => {
  const whole: Document = { type: 'doc', content: blocks }
  if (parseDocument(whole).ok) {
    return { document: whole, truncated: false }
  }
  const keep = longestPrefix(blocks)
  if (keep > 0) {
    return {
      document: { type: 'doc', content: [...blocks.slice(0, keep), noteBlock] },
      truncated: true,
    }
  }
  const text = flattened(blocks)
  const retry = longestPrefix(text)

  return {
    document: { type: 'doc', content: [...text.slice(0, retry), noteBlock] },
    truncated: true,
  }
}
