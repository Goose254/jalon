/*
 * Conversion d'un texte Markdown en document riche, l'inverse de `toMarkdown` : titres, paragraphes, marques, code,
 * listes, tâches, citations, liens, tableaux et encadrés (pages), références de tickets. Le texte est seulement
 * analysé, jamais rendu : le HTML y reste du texte brut, et le résultat passe par les validateurs ordinaires, qui
 * refusent ce qui sort des bornes. Les titres de niveau 4 à 6 deviennent des titres de niveau 3. Point d'entrée à part
 * (`@jalon/editor/from-markdown`) : l'analyseur reste hors de l'interface.
 */

// -- Imports bibliothèques --
import { Lexer } from 'marked'
import type { Token } from 'marked'

// -- Imports internes --
import { blocks } from './from-markdown-blocks.js'
import type { BlockContext } from './from-markdown-blocks.js'
import { parseDocument, parsePageDocument } from './parse.js'
import type { ParseResult, PageParseResult } from './parse.js'

export { candidateIssueKeys } from './from-markdown-inline.js'

/** Taille maximale du texte analysé, en caractères. */
export const MARKDOWN_MAX_LENGTH = 400_000

export type FromMarkdownOptions = {
  /** Clés de tickets que l'appelant peut lire : seules celles-ci deviennent des références. */
  issueKeys?: ReadonlySet<string>
}

const NO_KEYS: ReadonlySet<string> = new Set()

const lex = (markdown: string): Token[] | null => {
  try {
    return new Lexer({ gfm: true, breaks: false }).lex(markdown)
  } catch {
    // Une imbrication qui épuise la pile : le texte est refusé comme trop profond.
    return null
  }
}

const build = (markdown: string, page: boolean, options: FromMarkdownOptions): unknown => {
  const tokens = lex(markdown)
  if (tokens === null) {
    return null
  }
  const context: BlockContext = {
    page,
    inline: { issueKeys: options.issueKeys ?? NO_KEYS },
  }

  return { type: 'doc', content: blocks(tokens, context) }
}

/** Le texte en document de ticket (description, commentaire) ; les tableaux y restent du texte. */
export const markdownToDocument = (
  markdown: string,
  options: FromMarkdownOptions = {},
): ParseResult => {
  if (markdown.length > MARKDOWN_MAX_LENGTH) {
    return { ok: false, reason: 'too_large' }
  }
  const built = build(markdown, false, options)

  return built === null ? { ok: false, reason: 'too_deep' } : parseDocument(built)
}

/** Le texte en document de page : tableaux et encadrés compris. */
export const markdownToPageDocument = (
  markdown: string,
  options: FromMarkdownOptions = {},
): PageParseResult => {
  if (markdown.length > MARKDOWN_MAX_LENGTH) {
    return { ok: false, reason: 'too_large' }
  }
  const built = build(markdown, true, options)

  return built === null ? { ok: false, reason: 'too_deep' } : parsePageDocument(built)
}
