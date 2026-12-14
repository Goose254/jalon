/*
 * Choix de la langue de l'interface. Ordre : la préférence de la personne connectée, puis le choix gardé sur ce
 * navigateur, puis la langue par défaut de l'instance, puis celle du navigateur quand elle est connue, sinon le
 * français. Le choix gardé est aussi tenu en mémoire : un navigateur qui refuse le stockage garde la langue de la visite.
 */

// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, isLanguage } from '@jalon/shared'
import type { Language } from '@jalon/shared'

/** Clé du stockage local, lue aussi par `display-init.js` pour poser la langue de la page avant le chargement. */
export const LANGUAGE_STORAGE_KEY: string = 'jalon-language'

/** Les sources d'une langue, de la plus forte à la plus faible ; `null` quand une source ne dit rien. */
export type LanguageSources = {
  preference: Language | null
  stored: Language | null
  instance: Language | null
  browser: Language | null
}

let remembered: Language | null = null

/** La langue gardée sur ce navigateur, ou `null`. */
export const readStoredLanguage = (): Language | null => {
  if (remembered !== null) {
    return remembered
  }
  try {
    const value: string | null = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)

    return isLanguage(value) ? value : null
  } catch {
    return null
  }
}

/** Garde la langue sur ce navigateur ; sans stockage, pour la visite seulement. */
export const rememberLanguage = (language: Language): void => {
  remembered = language
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Le choix vaut alors pour cette visite seulement.
  }
}

/** La première langue du navigateur que l'interface connaît (`en-US` donne `en`), ou `null`. */
export const browserLanguage = (
  languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages,
): Language | null => {
  for (const tag of languages) {
    const primary: string = tag.split('-')[0]?.toLowerCase() ?? ''
    if (isLanguage(primary)) {
      return primary
    }
  }

  return null
}

/** La langue à afficher, selon l'ordre des sources. */
export const resolveLanguage = (sources: LanguageSources): Language =>
  sources.preference ?? sources.stored ?? sources.instance ?? sources.browser ?? DEFAULT_LANGUAGE
