/*
 * Passage entre l'état Yjs d'une page et son document. Le JSON se dérive sur une copie du document, avec le schéma
 * exact du validateur : dériver sur le document vivant supprimerait les nœuds inconnus chez tous les participants.
 */

// -- Imports bibliothèques --
import { emptyDocument, parsePageDocument, toPlainText } from '@jalon/editor'
import type { PageDocument } from '@jalon/editor'
import { PAGE_FIELD, pageSchema } from '@jalon/editor/extensions'
import { prosemirrorJSONToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from '@tiptap/y-tiptap'
import * as Y from 'yjs'

/** Résultat d'une dérivation : le document et son texte, ou la raison pour laquelle l'état n'en donne pas. */
export type Derived =
  { ok: true; document: PageDocument; text: string } | { ok: false; reason: string }

/** Dérive le document d'un état Yjs, sur une copie ; un fragment jamais écrit donne le document vide. */
export const deriveDocument = (state: Uint8Array): Derived => {
  const copy = new Y.Doc()
  try {
    Y.applyUpdate(copy, state)
    const fragment = copy.getXmlFragment(PAGE_FIELD)
    const json: unknown =
      fragment.length === 0
        ? emptyDocument()
        : yXmlFragmentToProseMirrorRootNode(fragment, pageSchema()).toJSON()
    const parsed = parsePageDocument(json)

    return parsed.ok
      ? { ok: true, document: parsed.document, text: toPlainText(parsed.document) }
      : { ok: false, reason: parsed.reason }
  } catch {
    return { ok: false, reason: 'derive' }
  } finally {
    copy.destroy()
  }
}

/** Écrit le document dans le fragment de la page : un fragment vide est rempli, un fragment rempli est mis à jour par différence. */
export const writeDocument = (document: Y.Doc, json: PageDocument): void => {
  prosemirrorJSONToYXmlFragment(pageSchema(), json, document.getXmlFragment(PAGE_FIELD))
}
