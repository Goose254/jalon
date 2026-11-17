// -- Imports internes --
import type { Excerpt, MatchRange } from './search.types.js'

/** Repères de surlignage posés par la base autour des passages trouvés : deux caractères d'usage privé, jamais du texte. */
export const MARK_START = String.fromCharCode(0xe000)
export const MARK_STOP = String.fromCharCode(0xe001)

/**
 * Le générateur d'extraits de la base prend `<...>` pour du balisage et le retire. Les chevrons passent par ces deux
 * caractères d'usage privé pendant le calcul, puis `unmark` les rétablit : le texte de l'extrait reste celui de
 * l'utilisateur.
 */
export const ANGLE_OPEN = String.fromCharCode(0xe002)
export const ANGLE_CLOSE = String.fromCharCode(0xe003)

/** Texte sans repères et position de chaque passage marqué. */
export const unmark = (marked: string): Excerpt => {
  const matches: MatchRange[] = []
  let text = ''
  let open: number | null = null
  for (const char of marked) {
    if (char === MARK_START) {
      open = text.length
    } else if (char === MARK_STOP) {
      if (open !== null && text.length > open) {
        matches.push({ start: open, end: text.length })
      }
      open = null
    } else {
      text += char === ANGLE_OPEN ? '<' : char === ANGLE_CLOSE ? '>' : char
    }
  }

  return { text, matches }
}

/** L'extrait à servir : celui du corps quand il contient une correspondance, sinon `null`. */
export const excerptOf = (bodyMarked: string): Excerpt | null => {
  const excerpt = unmark(bodyMarked)

  return excerpt.matches.length > 0 ? excerpt : null
}
