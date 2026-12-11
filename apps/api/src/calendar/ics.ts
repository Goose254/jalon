/*
 * Écriture d'un fichier iCalendar (RFC 5545) : des événements d'une journée entière, des lignes terminées par CRLF et
 * repliées à 75 octets sans couper un caractère UTF-8, les textes échappés. Rien d'autre que ce que le calendrier
 * montre n'y entre.
 */

/** Longueur maximale d'une ligne, en octets, sans le saut de ligne. */
const LINE_OCTETS = 75

/** Un événement d'une journée entière ou de plusieurs : `end` est le dernier jour compris. */
export type IcsEvent = {
  uid: string
  summary: string
  /** Dates `AAAA-MM-JJ`. */
  start: string
  end: string
  description?: string
  url?: string
}

/** Un texte iCalendar : barre oblique inverse, point-virgule, virgule et saut de ligne échappés ; les CR disparaissent. */
export const escapeText = (value: string): string =>
  value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .replaceAll('\n', '\\n')

/**
 * Une ligne repliée : des morceaux d'au plus 75 octets, chaque suite commençant par une espace (comptée dans ses 75
 * octets). La coupe tombe toujours entre deux caractères, jamais au milieu d'une séquence UTF-8.
 */
export const foldLine = (line: string): string => {
  const parts: string[] = []
  let current = ''
  let octets = 0
  for (const char of line) {
    const size = Buffer.byteLength(char, 'utf8')
    const limit = parts.length === 0 ? LINE_OCTETS : LINE_OCTETS - 1
    if (octets + size > limit) {
      parts.push(current)
      current = ''
      octets = 0
    }
    current += char
    octets += size
  }
  parts.push(current)

  return parts.join('\r\n ')
}

/** `AAAA-MM-JJ` vers la forme DATE d'iCalendar, `AAAAMMJJ`. */
const icsDate = (date: string): string => date.replaceAll('-', '')

/** Le lendemain d'une date : la fin d'un événement d'une journée est exclue. */
const nextDay = (date: string): string => {
  const next = new Date(`${date}T00:00:00.000Z`)
  next.setUTCDate(next.getUTCDate() + 1)

  return next.toISOString().slice(0, 10)
}

/** Un instant UTC à la forme DATE-TIME d'iCalendar, `AAAAMMJJTHHMMSSZ`. */
const icsStamp = (at: Date): string => `${at.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`

/** Le fichier complet : l'en-tête du calendrier, un VEVENT par événement, chaque ligne repliée et terminée par CRLF. */
export const writeIcs = (name: string, events: readonly IcsEvent[], now: Date): string => {
  const stamp = icsStamp(now)
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jalon//Calendrier//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(name)}`,
  ]
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(event.start)}`,
      `DTEND;VALUE=DATE:${icsDate(nextDay(event.end))}`,
      `SUMMARY:${escapeText(event.summary)}`,
      ...(event.description === undefined ? [] : [`DESCRIPTION:${escapeText(event.description)}`]),
      ...(event.url === undefined ? [] : [`URL:${event.url}`]),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')

  return lines.map((line) => `${foldLine(line)}\r\n`).join('')
}
