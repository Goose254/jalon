/*
 * Messages écartés avant toute autre lecture : réponses automatiques, listes de diffusion, envois en nombre, rebonds
 * et courrier de Jalon lui-même. Rien de tout cela n'est écrit par une personne, et y répondre ferait boucler.
 */

// -- Imports bibliothèques --
import type { InboundRefusal } from '@jalon/shared'

// -- Imports internes --
import type { RawHeaderLine } from './auth-results.js'

/** En-tête que porte chaque courriel envoyé par l'instance ; sa présence suffit à écarter un message. */
export const OWN_MAIL_HEADER = 'X-Jalon-Loop'

const valueOf = (entry: RawHeaderLine): string =>
  entry.line
    .slice(entry.line.indexOf(':') + 1)
    .replace(/\r?\n[ \t]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .trim()

const values = (lines: readonly RawHeaderLine[], key: string): string[] =>
  lines.filter((entry) => entry.key === key).map(valueOf)

/**
 * En-têtes qu'un répondeur ou une boucle pose : leur seule présence écarte le message, quelle que soit leur valeur. Le
 * sujet n'est jamais un critère.
 */
const AUTOMATIC_HEADERS: readonly string[] = [
  'x-auto-response-suppress',
  'x-autoreply',
  'x-autorespond',
  'x-autoresponder',
  'x-loop',
]

/** Le motif qui écarte le message, ou `null` quand il peut venir d'une personne. */
export const automationReason = (lines: readonly RawHeaderLine[]): InboundRefusal | null => {
  if (values(lines, OWN_MAIL_HEADER.toLowerCase()).length > 0) {
    return 'own_mail'
  }
  const submitted = values(lines, 'auto-submitted').map(
    (value) => value.split(';')[0]?.trim().toLowerCase() ?? '',
  )
  const precedence = values(lines, 'precedence').map((value) => value.toLowerCase())
  if (
    submitted.some((value) => value !== 'no') ||
    AUTOMATIC_HEADERS.some((key) => values(lines, key).length > 0) ||
    precedence.includes('auto_reply')
  ) {
    return 'auto_submitted'
  }
  if (precedence.some((value) => ['bulk', 'list', 'junk'].includes(value))) {
    return 'bulk'
  }
  if (values(lines, 'list-id').length > 0 || values(lines, 'list-unsubscribe').length > 0) {
    return 'mailing_list'
  }
  if (values(lines, 'return-path').some((value) => /^<\s*>$/.test(value))) {
    return 'null_sender'
  }

  return null
}
