// -- Imports bibliothèques --
import { PROJECT_KEY_PATTERN } from '@jalon/shared'

/** Longueur maximale d'une clé de projet. */
const KEY_MAX_LENGTH: number = 10

const stripAccents = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Force la saisie d'une clé : majuscules, lettres et chiffres seulement, dix caractères au plus. */
export const normalizeProjectKey = (value: string): string =>
  stripAccents(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, KEY_MAX_LENGTH)

/**
 * Clé suggérée par un nom : les capitales de ses mots, ou les trois premières lettres quand le nom n'a
 * qu'un mot. Vide tant que le nom ne donne pas de quoi former une clé valide.
 */
export const suggestProjectKey = (name: string): string => {
  const words: string[] = stripAccents(name)
    .split(/[^A-Za-z0-9]+/)
    .filter((word: string): boolean => word !== '')
  const initials: string = normalizeProjectKey(
    words.map((word: string): string => word[0] ?? '').join(''),
  )
  const candidate: string =
    initials.length >= 2 ? initials : normalizeProjectKey(words.join('')).slice(0, 3)
  const key: string = candidate.replace(/^[0-9]+/, '')

  return PROJECT_KEY_PATTERN.test(key) ? key : ''
}
