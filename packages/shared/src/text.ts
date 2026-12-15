/*
 * Caractères de contrôle dans un texte reçu. PostgreSQL refuse le caractère nul dans une colonne de texte comme dans
 * un JSON : une saisie qui en contient est refusée à l'entrée (400), jamais en écrivant (500).
 */

/** Vrai pour un caractère de contrôle autre que la tabulation, le saut de ligne et le retour chariot. */
const isForbiddenControl = (code: number): boolean =>
  (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f

/** Vrai quand le texte porte un caractère de contrôle hors tabulation et fin de ligne. */
export const hasControlCharacters = (text: string): boolean => {
  for (let index = 0; index < text.length; index += 1) {
    if (isForbiddenControl(text.charCodeAt(index))) {
      return true
    }
  }

  return false
}

/** Vrai quand une valeur reçue (texte, liste ou objet, à toute profondeur, clés comprises) porte un caractère nul. */
export const containsNul = (value: unknown): boolean => {
  const pending: unknown[] = [value]
  while (pending.length > 0) {
    const current = pending.pop()
    if (typeof current === 'string') {
      if (current.includes('\u0000')) {
        return true
      }
    } else if (Array.isArray(current)) {
      for (const child of current) {
        pending.push(child)
      }
    } else if (typeof current === 'object' && current !== null) {
      for (const [key, child] of Object.entries(current)) {
        pending.push(key, child)
      }
    }
  }

  return false
}
