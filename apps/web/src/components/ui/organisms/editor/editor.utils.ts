// -- Imports bibliothèques --
import { isEmptyDocument, parseDocument, type Document } from '@jalon/editor'

// -- Imports internes --
import type { EditorMember, EditorSnapshot } from '@/components/ui/organisms/types/editor.types'

/** Texte sans accents ni casse, pour comparer une saisie à un nom. */
export const normalizeSearch = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Passe le JSON de l'éditeur par le validateur du serveur : un contenu que le schéma refuse donne un
 * document nul, jamais un document réparé.
 */
export const snapshotOf = (json: unknown): EditorSnapshot => {
  const result = parseDocument(json)
  const document: Document | null = result.ok ? result.document : null

  return { document, empty: document !== null && isEmptyDocument(document) }
}

/** Adresse saisie à la main : sans schéma, une adresse e-mail devient `mailto:` et le reste `https://`. */
export const toHref = (input: string): string => {
  const value: string = input.trim()
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return value
  }

  return /^[^\s/@]+@[^\s/@]+$/.test(value) ? `mailto:${value}` : `https://${value}`
}

/** Nom de la personne mentionnée parmi celles que l'on voit, ou `null` quand elle ne se résout pas. */
export const memberName = (members: readonly EditorMember[], userId: string): string | null =>
  members.find((member: EditorMember): boolean => member.id === userId)?.displayName ?? null
