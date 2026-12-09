/*
 * Un fichier Markdown importé comme page. L'en-tête YAML (`---` en tête du texte, fermé par `---` ou `...`) est
 * écarté, sauf sa clé `title`, qui donne le titre. À défaut, un titre de niveau 1 en tête du texte donne le titre et
 * quitte le corps ; il le quitte aussi quand il répète le titre de l'en-tête. Pur et sans analyseur : l'interface s'en
 * sert pour proposer le titre, le serveur pour préparer le corps avant de le convertir.
 */

/** Ce qu'un fichier donne à la page : son titre, quand le texte en porte un, et le corps à convertir. */
export type MarkdownFile = { title: string | null; body: string }

const FENCE_OPEN = /^---[ \t]*$/
const FENCE_CLOSE = /^(?:---|\.\.\.)[ \t]*$/
const TITLE_KEY = /^title[ \t]*:[ \t]*(.*)$/
const LEVEL_ONE = /^ {0,3}#[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/

const collapse = (text: string): string => text.replace(/\s+/g, ' ').trim()

/** La valeur d'une clé YAML sur une ligne, sans ses guillemets ; nulle quand elle est vide. */
const scalar = (raw: string): string | null => {
  const value = raw.trim()
  const quoted = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value)
  const text = collapse(quoted === null ? value.replace(/[ \t]+#.*$/, '') : (quoted[1] ?? ''))

  return text === '' ? null : text
}

/** L'en-tête en tête des lignes : le nombre de lignes qu'il occupe et son titre ; nul sans en-tête fermé. */
const frontMatter = (lines: readonly string[]): { length: number; title: string | null } | null => {
  if (!FENCE_OPEN.test(lines[0] ?? '')) {
    return null
  }
  const end = lines.findIndex((line, index) => index > 0 && FENCE_CLOSE.test(line))
  if (end === -1) {
    return null
  }
  const key = lines
    .slice(1, end)
    .map((line) => TITLE_KEY.exec(line))
    .find((match) => match !== null)

  return { length: end + 1, title: key === undefined ? null : scalar(key?.[1] ?? '') }
}

/** Le titre et le corps d'un fichier Markdown. */
export const splitMarkdownFile = (text: string): MarkdownFile => {
  let lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
  const header = frontMatter(lines)
  if (header !== null) {
    lines = lines.slice(header.length)
  }
  const first = lines.findIndex((line) => line.trim() !== '')
  lines = first === -1 ? [] : lines.slice(first)
  const heading = LEVEL_ONE.exec(lines[0] ?? '')
  const headingTitle = heading === null ? null : collapse(heading[1] ?? '')
  const title = header?.title ?? (headingTitle === '' ? null : headingTitle)
  if (headingTitle !== null && headingTitle !== '' && headingTitle === title) {
    lines = lines.slice(1)
  }

  return {
    title,
    body: lines
      .join('\n')
      .replace(/^\s*\n/, '')
      .trimEnd(),
  }
}

/** Vrai pour un texte sans caractère de contrôle autre que la tabulation et les fins de ligne : pas un fichier binaire. */
export const isPlainText = (text: string): boolean => {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      return false
    }
  }

  return true
}
