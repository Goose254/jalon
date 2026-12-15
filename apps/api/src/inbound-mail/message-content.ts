/*
 * Ce qu'un message devient : un titre tiré du sujet et un document de paragraphes de texte brut. Aucune mention ni
 * référence n'est résolue et aucun HTML ne passe : le document est validé comme ceux de l'interface.
 */

// -- Imports bibliothèques --
import { documentSchema } from '@jalon/editor'
import type { Document } from '@jalon/editor'
import { ISSUE_TITLE_MAX } from '@jalon/shared'

// -- Imports internes --
import { htmlToText } from './html-text.js'
import { guestCommentDocument } from '../guests/guest-document.js'

/** Longueur maximale du texte d'un message, en caractères ; au-delà, le message est refusé. */
export const BODY_MAX_CHARS = 20_000

const PREFIX = /^\s*(re|fwd?|tr|aw|wg|réf|ref)\s*(\[\d+\])?\s*:\s*/i

/** Retire les caractères de contrôle (sauf les fins de ligne) et les marques de direction. */
const clean = (text: string): string =>
  [...text]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0

      return (
        char === '\n' ||
        (code >= 0x20 && code !== 0x7f && !(code >= 0x80 && code <= 0x9f)) ||
        char === '\t'
      )
    })
    .join('')
    .replace(/\t/g, '    ')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')

/** Titre d'un ticket : le sujet sans ses préfixes de réponse et de transfert, sur une ligne ; `fallback` s'il est vide. */
export const ticketTitle = (subject: string | undefined, fallback: string): string => {
  let title = clean(subject ?? '').replace(/\s+/g, ' ')
  for (let previous = ''; previous !== title;) {
    previous = title
    title = title.replace(PREFIX, '')
  }
  const trimmed = [...title.trim()].slice(0, ISSUE_TITLE_MAX).join('').trim()

  return trimmed === '' ? fallback : trimmed
}

/** Le texte d'un message : sa partie `text/plain`, à défaut son HTML converti ; `null` quand il dépasse la limite. */
export const bodyText = (
  text: string | undefined,
  html: string | false | undefined,
): string | null => {
  const raw =
    text !== undefined && text.trim() !== ''
      ? text
      : typeof html === 'string'
        ? htmlToText(html, BODY_MAX_CHARS + 1)
        : ''
  const cleaned = clean(raw.replace(/\r\n?/g, '\n')).trim()

  return cleaned.length > BODY_MAX_CHARS ? null : cleaned
}

/** Le document d'un texte, un paragraphe par ligne ; `null` quand il ne passe pas la validation des documents. */
export const textDocument = (text: string): Document | null => {
  const parsed = documentSchema.safeParse(guestCommentDocument(text))

  return parsed.success ? parsed.data : null
}
