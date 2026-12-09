// -- Imports bibliothèques --
import { isPlainText, splitMarkdownFile } from '@jalon/editor'

// -- Imports internes --
import type { ImportEntry, ImportRefusal } from '@/pages/spaces/import/import.types'

/** Nombre maximal de fichiers d'un import. */
export const IMPORT_MAX_FILES: number = 20

/** Extensions acceptées, pour le sélecteur de fichiers. */
export const IMPORT_ACCEPT: string = '.md,.markdown,.txt'

/** Titre maximal d'une page, le même que côté serveur. */
const TITLE_MAX: number = 200

/** Plafond du corps JSON qu'accepte l'API, en octets : au-delà, la requête est refusée avant toute lecture. */
const REQUEST_MAX_BYTES: number = 100 * 1024

/** Place réservée dans le corps de la requête au titre, au parent et aux clés. */
const REQUEST_OVERHEAD_BYTES: number = 1024

const EXTENSION: RegExp = /\.(md|markdown|txt)$/i

/** Le nom du fichier sans son extension. */
export const baseName = (fileName: string): string => {
  const dot: number = fileName.lastIndexOf('.')

  return (dot > 0 ? fileName.slice(0, dot) : fileName).trim()
}

/** Le titre de la page : celui que porte le texte, sinon le nom du fichier. */
export const titleOf = (text: string, fileName: string): string =>
  (splitMarkdownFile(text).title ?? baseName(fileName)).slice(0, TITLE_MAX)

/** Vrai quand le texte, encodé dans le corps de la requête, dépasse ce que l'API accepte. */
const tooLargeToSend = (text: string): boolean =>
  new Blob([JSON.stringify(text)]).size + REQUEST_OVERHEAD_BYTES > REQUEST_MAX_BYTES

/** Le texte UTF-8 du fichier ; nul pour un contenu qui n'est pas du texte. */
const readText = async (file: File): Promise<string | null> => {
  try {
    const text: string = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())

    return isPlainText(text) ? text : null
  } catch {
    return null
  }
}

const refused = (key: string, file: File, refusal: ImportRefusal): ImportEntry => ({
  key,
  fileName: file.name,
  size: file.size,
  title: baseName(file.name).slice(0, TITLE_MAX),
  markdown: '',
  refusal,
  status: 'waiting',
  pageId: null,
  error: null,
})

/** Lit un fichier choisi et dit, avant tout envoi, s'il sera refusé. */
export const readImportFile = async (key: string, file: File): Promise<ImportEntry> => {
  if (!EXTENSION.test(file.name)) {
    return refused(key, file, 'type')
  }
  if (file.size > REQUEST_MAX_BYTES) {
    return refused(key, file, 'tooLarge')
  }
  const text: string | null = await readText(file)
  if (text === null) {
    return refused(key, file, 'binary')
  }
  if (text.trim() === '') {
    return refused(key, file, 'empty')
  }
  if (tooLargeToSend(text)) {
    return refused(key, file, 'tooLarge')
  }

  return {
    ...refused(key, file, 'type'),
    title: titleOf(text, file.name),
    markdown: text,
    refusal: null,
  }
}

/** Refuse les fichiers acceptés au-delà du nombre maximal, en comptant ceux déjà dans la liste. */
export const capEntries = (
  existing: readonly ImportEntry[],
  added: readonly ImportEntry[],
): ImportEntry[] => {
  let accepted: number = existing.filter(
    (entry: ImportEntry): boolean => entry.refusal === null,
  ).length

  return added.map((entry: ImportEntry): ImportEntry => {
    if (entry.refusal !== null) {
      return entry
    }
    accepted += 1

    return accepted > IMPORT_MAX_FILES ? { ...entry, markdown: '', refusal: 'tooMany' } : entry
  })
}
