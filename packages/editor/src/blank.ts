// -- Imports internes --
import type { Document } from './types.js'
import { walk } from './walk.js'

/** Le document vide d'un éditeur neuf : un paragraphe sans contenu. */
export const emptyDocument = (): Document => ({ type: 'doc', content: [{ type: 'paragraph' }] })

/** Vrai quand le document ne porte rien à lire : aucun texte hors blancs, ni mention, ni référence, ni filet. */
export const isEmptyDocument = (document: Document): boolean => {
  let meaningful = false
  walk(document, (node) => {
    if (
      (node.type === 'text' && node.text.trim() !== '') ||
      node.type === 'mention' ||
      node.type === 'issueRef' ||
      node.type === 'horizontalRule'
    ) {
      meaningful = true
    }
  })

  return !meaningful
}
