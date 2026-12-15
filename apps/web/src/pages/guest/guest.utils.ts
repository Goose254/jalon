// -- Imports bibliothèques --
import { parseDocument, type Document, type ParseResult } from '@jalon/editor'

/** Document d'un ticket partagé, relu par le même analyseur que l'éditeur ; illisible, rien n'est affiché. */
export const guestDocument = (value: unknown): Document | null => {
  const parsed: ParseResult = parseDocument(value)

  return parsed.ok ? parsed.document : null
}
