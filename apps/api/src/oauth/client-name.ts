// -- Imports internes --
import { MAX_CLIENT_NAME_LENGTH } from './oauth.constants.js'

/**
 * Caractères permis dans un nom de client, après normalisation NFKC : lettres de l'écriture latine (accents compris),
 * chiffres ASCII, espace et une ponctuation courte. Toute autre écriture, marque combinante isolée, caractère de mise en
 * forme ou de contrôle, séparateur de ligne ou blanc particulier refuse le nom : rien n'est retiré en silence, et un
 * nom affiché ne peut ni se rendre invisible ni imiter un autre par des lettres d'une autre écriture.
 */
const ALLOWED = /^[\p{Script=Latin}0-9 .,:;'()[\]&+/!?@#_-]+$/u

/** Un caractère de l'écriture latine qui n'est pas une lettre (chiffres romains, symboles) ne compte pas. */
const LATIN_NON_LETTER = /(?!\p{L})\p{Script=Latin}/u

const LETTER_OR_DIGIT = /[\p{L}0-9]/u

/**
 * Le nom déclaré, normalisé (NFKC), ou `null` quand il est refusé : vide, trop long, entouré d'espaces, sans lettre ni
 * chiffre, ou portant un caractère hors de la liste permise.
 */
export const acceptableClientName = (value: string): string | null => {
  const name = value.normalize('NFKC')
  if (
    name.length === 0 ||
    name.length > MAX_CLIENT_NAME_LENGTH ||
    name !== name.trim() ||
    !ALLOWED.test(name) ||
    LATIN_NON_LETTER.test(name) ||
    !LETTER_OR_DIGIT.test(name)
  ) {
    return null
  }

  return name
}
