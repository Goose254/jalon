/*
 * Conversion d'un document Atlassian Document Format vers le document riche de l'éditeur. Un nœud sans équivalent
 * devient son texte et est compté, jamais perdu en silence ; le résultat passe toujours `parseDocument`.
 */

// -- Imports bibliothèques --
import { isEmptyDocument } from '@jalon/editor'
import type { BlockNode } from '@jalon/editor'

// -- Imports internes --
import { blocksOf } from './adf-blocks.js'
import { buildDocument } from './adf-fit.js'
import { asNode, childrenOf, typeOf } from './adf-types.js'
import type { AdfContext, AdfResult, Tally } from './adf-types.js'

export type { AdfContext, AdfResult } from './adf-types.js'
export { buildDocument, TRUNCATION_NOTE } from './adf-fit.js'

/** Les blocs d'un document ADF ; un texte brut (champ multiligne rendu en texte) devient un paragraphe par ligne. */
export const adfBlocks = (adf: unknown, context: AdfContext, tally: Tally): BlockNode[] => {
  if (typeof adf === 'string') {
    return adf
      .split(/\r?\n/)
      .map((line): BlockNode =>
        line === ''
          ? { type: 'paragraph' }
          : { type: 'paragraph', content: [{ type: 'text', text: line }] },
      )
  }
  const node = asNode(adf)

  return node !== null && typeOf(node) === 'doc' ? blocksOf(childrenOf(node), context, tally) : []
}

/** Convertit une description ou un commentaire ADF ; `null`, vide ou sans contenu lisible donne `null`. */
export const adfToDocument = (adf: unknown, context: AdfContext): AdfResult => {
  const unsupported: Tally = {}
  const blocks = adfBlocks(adf, context, unsupported)
  if (blocks.length === 0) {
    return { document: null, unsupported, truncated: false }
  }
  const { document, truncated } = buildDocument(blocks)

  return { document: isEmptyDocument(document) ? null : document, unsupported, truncated }
}
