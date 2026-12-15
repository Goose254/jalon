/*
 * Retire d'une réponse le message cité et la signature, avec des règles fixes et prudentes : en cas de doute, le texte
 * reste. Sont retirés les lignes citées (`>`), la ligne « On ... wrote: » / « Le ... a écrit : » qui précède une
 * citation, tout ce qui suit le séparateur de signature `-- ` et tout ce qui suit l'en-tête du message d'origine
 * d'Outlook.
 */

const ATTRIBUTION_START = /^\s*(on|le)\s/i
const ATTRIBUTION_END = /(wrote|a écrit|a ecrit)\s*:\s*$/i
const SIGNATURE = /^--\s?$/
const OUTLOOK_SEPARATOR = /^\s*-{2,}\s*(original message|message d'origine)\s*-{2,}\s*$/i
const OUTLOOK_RULE = /^\s*_{10,}\s*$/
const OUTLOOK_FROM = /^\s*\*?(from|de)\s*:\*?\s/i
const OUTLOOK_DATE = /^\s*\*?(sent|envoyé|date)\s*:\*?\s/i
const OUTLOOK_SUBJECT = /^\s*\*?(subject|objet)\s*:\*?\s/i

const isQuote = (line: string): boolean => line.trimStart().startsWith('>')

const nextFilled = (lines: readonly string[], from: number): number => {
  let index = from
  while (index < lines.length && (lines[index] ?? '').trim() === '') {
    index += 1
  }

  return index
}

/**
 * Longueur d'une ligne d'attribution qui commence en `index` (une ou deux lignes, les clients la coupent parfois),
 * suivie d'une citation ; 0 sinon.
 */
const attributionAt = (lines: readonly string[], index: number): number => {
  const line = lines[index] ?? ''
  if (!ATTRIBUTION_START.test(line)) {
    return 0
  }
  for (const span of [1, 2]) {
    const text = lines.slice(index, index + span).join(' ')
    if (ATTRIBUTION_END.test(text) && isQuote(lines[nextFilled(lines, index + span)] ?? '')) {
      return span
    }
  }

  return 0
}

/** Vrai quand un bloc d'en-tête d'Outlook (De, Envoyé ou Date, Objet) commence en `index`. */
const outlookHeaderAt = (lines: readonly string[], index: number): boolean => {
  if (!OUTLOOK_FROM.test(lines[index] ?? '')) {
    return false
  }
  const window = lines.slice(index + 1, index + 7)

  return (
    window.some((line) => OUTLOOK_DATE.test(line)) &&
    window.some((line) => OUTLOOK_SUBJECT.test(line))
  )
}

/** Le texte écrit par la personne, sans citation ni signature ; vide quand il ne reste rien. */
export const stripReply = (text: string): string => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let end = lines.length
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    if (SIGNATURE.test(line) || OUTLOOK_SEPARATOR.test(line) || outlookHeaderAt(lines, index)) {
      end = index
      break
    }
    if (OUTLOOK_RULE.test(line) && outlookHeaderAt(lines, nextFilled(lines, index + 1))) {
      end = index
      break
    }
  }
  const kept: string[] = []
  for (let index = 0; index < end; index += 1) {
    const span = attributionAt(lines, index)
    if (span > 0) {
      index += span - 1
      continue
    }
    const line = lines[index] ?? ''
    if (!isQuote(line)) {
      kept.push(line.trimEnd())
    }
  }

  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
