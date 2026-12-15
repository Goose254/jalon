/*
 * Lecture de l'en-tête `Authentication-Results` (RFC 8601) et décision DMARC. Seul le serveur de courrier de l'instance
 * est cru : on ne lit que le bloc d'en-têtes qu'il a écrits en haut du message, jamais ceux qu'un expéditeur a pu placer
 * plus bas pour se faire passer pour lui.
 */

// -- Imports bibliothèques --
import { domainToASCII } from 'node:url'

/** Un résultat d'une méthode : `dmarc=pass header.from=example.com` donne `{ method: 'dmarc', result: 'pass', ... }`. */
export type AuthResult = { method: string; result: string; props: Record<string, string> }

export type AuthResultsHeader = { authservId: string; results: AuthResult[] }

/** Une ligne brute d'en-tête, dans l'ordre du message : nom en minuscules et ligne entière, pliage compris. */
export type RawHeaderLine = { key: string; line: string }

export type DmarcVerdict = { ok: true } | { ok: false; reason: 'auth_missing' | 'dmarc_failed' }

class AuthResultsSyntaxError extends Error {}

const KEYWORD = /[A-Za-z0-9_.-]/

/** Lecteur à curseur : les commentaires (imbriqués) et les blancs s'ignorent partout où la grammaire les permet. */
class Reader {
  private pos = 0

  constructor(private readonly text: string) {}

  get done(): boolean {
    return this.pos >= this.text.length
  }

  peek(): string {
    return this.text.charAt(this.pos)
  }

  skipCfws(): void {
    while (!this.done) {
      const char = this.peek()
      if (/\s/.test(char)) {
        this.pos += 1
      } else if (char === '(') {
        this.skipComment()
      } else {
        return
      }
    }
  }

  expect(char: string): void {
    if (this.peek() !== char) {
      throw new AuthResultsSyntaxError(char)
    }
    this.pos += 1
  }

  keyword(): string {
    const start = this.pos
    while (!this.done && KEYWORD.test(this.peek())) {
      this.pos += 1
    }
    if (start === this.pos) {
      throw new AuthResultsSyntaxError('keyword')
    }

    return this.text.slice(start, this.pos)
  }

  digits(): void {
    const start = this.pos
    while (/[0-9]/.test(this.peek())) {
      this.pos += 1
    }
    if (start === this.pos) {
      throw new AuthResultsSyntaxError('digits')
    }
  }

  /** Une valeur : une chaîne entre guillemets, ou tout ce qui va jusqu'au blanc, au `;` ou au commentaire suivant. */
  value(): string {
    if (this.peek() === '"') {
      return this.quoted()
    }
    const start = this.pos
    while (!this.done && !/[\s;()"]/.test(this.peek())) {
      this.pos += 1
    }
    if (start === this.pos) {
      throw new AuthResultsSyntaxError('value')
    }

    return this.text.slice(start, this.pos)
  }

  /** Vrai quand la suite immédiate est un numéro de version suivi d'un blanc, d'un `;` ou de la fin. */
  versionAhead(): boolean {
    return /^[0-9]+(?=[\s;(]|$)/.test(this.text.slice(this.pos))
  }

  private quoted(): string {
    this.pos += 1
    let out = ''
    while (!this.done) {
      const char = this.peek()
      this.pos += 1
      if (char === '\\') {
        out += this.peek()
        this.pos += 1
      } else if (char === '"') {
        return out
      } else {
        out += char
      }
    }
    throw new AuthResultsSyntaxError('quoted')
  }

  /**
   * Un commentaire, imbriqué ou non. Un guillemet non échappé laissé seul dans un commentaire rend l'en-tête illisible :
   * c'est la trace d'une adresse entre guillemets, recopiée par le serveur, dont une parenthèse fermerait le commentaire
   * avant l'heure pour glisser des résultats.
   */
  private skipComment(): void {
    let depth = 0
    let quotes = 0
    while (!this.done) {
      const char = this.peek()
      this.pos += 1
      if (char === '\\') {
        this.pos += 1
      } else if (char === '"') {
        quotes += 1
      } else if (char === '(') {
        depth += 1
      } else if (char === ')') {
        depth -= 1
        if (depth === 0) {
          if (quotes % 2 === 1) {
            throw new AuthResultsSyntaxError('comment')
          }

          return
        }
      }
    }
    throw new AuthResultsSyntaxError('comment')
  }
}

/** La valeur d'une ligne d'en-tête brute : sans le nom, plis défaits. */
const headerValue = (line: string): string =>
  line.slice(line.indexOf(':') + 1).replace(/\r?\n[ \t]/g, ' ')

/**
 * Propriétés sans point admises après un résultat, lues puis ignorées : `reason` (RFC 8601) et `action`, que Microsoft
 * 365 écrit après `dmarc=` (`dmarc=pass action=none header.from=...`). Tout autre mot sans point rend l'en-tête
 * illisible.
 */
const IGNORED_PROPERTIES: ReadonlySet<string> = new Set(['reason', 'action'])

/**
 * Un résultat après son nom de méthode : version éventuelle, `=`, résultat, puis motif et propriétés. Seules les
 * propriétés pointées (`header.from`, `smtp.mailfrom`) sont gardées.
 */
const parseResult = (reader: Reader, method: string): AuthResult => {
  reader.skipCfws()
  if (reader.peek() === '/') {
    reader.expect('/')
    reader.skipCfws()
    reader.digits()
    reader.skipCfws()
  }
  reader.expect('=')
  reader.skipCfws()
  const result = reader.keyword().toLowerCase()
  const props: Record<string, string> = {}
  for (;;) {
    reader.skipCfws()
    if (reader.done || reader.peek() === ';') {
      return { method, result, props }
    }
    const name = reader.keyword().toLowerCase()
    if (!name.includes('.') && !IGNORED_PROPERTIES.has(name)) {
      throw new AuthResultsSyntaxError('property')
    }
    reader.skipCfws()
    reader.expect('=')
    reader.skipCfws()
    const value = reader.value()
    if (name.includes('.')) {
      props[name] = value
    }
  }
}

/** Lit la valeur d'un en-tête `Authentication-Results` ; `null` quand elle ne suit pas la grammaire. */
export const parseAuthResults = (value: string): AuthResultsHeader | null => {
  try {
    const reader = new Reader(value)
    reader.skipCfws()
    const authservId = reader.value()
    reader.skipCfws()
    if (reader.versionAhead()) {
      reader.digits()
    }
    const results: AuthResult[] = []
    for (;;) {
      reader.skipCfws()
      if (reader.done) {
        return { authservId, results }
      }
      reader.expect(';')
      reader.skipCfws()
      const method = reader.keyword().toLowerCase()
      reader.skipCfws()
      if (method === 'none' && results.length === 0 && reader.done) {
        return { authservId, results }
      }
      results.push(parseResult(reader, method))
    }
  } catch (error) {
    if (error instanceof AuthResultsSyntaxError) {
      return null
    }
    throw error
  }
}

const sameDomain = (left: string, right: string): boolean => {
  const a = domainToASCII(left.trim().toLowerCase().replace(/\.$/, ''))

  return a !== '' && a === domainToASCII(right.trim().toLowerCase().replace(/\.$/, ''))
}

/**
 * Décision DMARC pour le domaine de `From:`. Le bloc de confiance est le premier en-tête `Authentication-Results` écrit
 * par `trustedId` (en partant du haut, donc le plus récent) et ceux qui le suivent immédiatement avec le même
 * identifiant ; tout ce qui vient plus bas est ignoré. Chaque résultat `dmarc` du bloc doit valoir `pass` pour ce
 * domaine, et il en faut au moins un ; un en-tête du bloc illisible, ou qui porte deux résultats `dmarc`, fait échouer.
 */
export const dmarcVerdict = (
  lines: readonly RawHeaderLine[],
  trustedId: string,
  fromDomain: string,
): DmarcVerdict => {
  const trusted = trustedId.toLowerCase()
  const parsed = lines.map((entry) => {
    if (entry.key !== 'authentication-results') {
      return null
    }
    const value = headerValue(entry.line)
    const header = parseAuthResults(value)
    const id = header?.authservId ?? /^[\s]*([^\s;(]+)/.exec(value)?.[1] ?? ''

    return { trusted: id.toLowerCase() === trusted, header }
  })
  const first = parsed.findIndex((entry) => entry?.trusted === true)
  if (first === -1) {
    return { ok: false, reason: 'auth_missing' }
  }
  const block: (AuthResultsHeader | null)[] = []
  for (let index = first; index < parsed.length; index += 1) {
    const entry = parsed[index]
    if (entry === null || entry === undefined || !entry.trusted) {
      break
    }
    block.push(entry.header)
  }
  const twice = (header: AuthResultsHeader | null): boolean =>
    (header?.results ?? []).filter((result) => result.method === 'dmarc').length > 1
  if (block.some((header) => header === null || twice(header))) {
    return { ok: false, reason: 'dmarc_failed' }
  }
  const dmarc = block.flatMap((header) =>
    (header?.results ?? []).filter((result) => result.method === 'dmarc'),
  )
  const passed =
    dmarc.length > 0 &&
    dmarc.every(
      (result) =>
        result.result === 'pass' &&
        result.props['header.from'] !== undefined &&
        sameDomain(result.props['header.from'], fromDomain),
    )

  return passed ? { ok: true } : { ok: false, reason: 'dmarc_failed' }
}
