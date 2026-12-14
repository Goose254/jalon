/*
 * Locale des dates, des nombres, des listes et des tris : celle de la langue affichée (`fr-FR`, ou `en-GB` pour
 * l'anglais : jour avant mois, horloge sur 24 h, semaine du lundi). Les formateurs sont gardés par locale et
 * reconstruits au changement de langue seulement.
 */

// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, LANGUAGE_LOCALES } from '@jalon/shared'
import type { Language } from '@jalon/shared'

let current: Language = DEFAULT_LANGUAGE

/** Fixe la langue des formats ; appelée à chaque changement de langue de l'interface. */
export const setFormatLanguage = (language: Language): void => {
  current = language
}

/** Locale des formats de la langue affichée. */
export const formatLocale = (): string => LANGUAGE_LOCALES[current]

/** Un formateur construit pour la locale courante, reconstruit seulement quand elle change. */
export const byLocale = <T>(build: (locale: string) => T): (() => T) => {
  let cached: { locale: string; value: T } | null = null

  return (): T => {
    const locale: string = formatLocale()
    if (cached?.locale !== locale) {
      cached = { locale, value: build(locale) }
    }

    return cached.value
  }
}

/** Compare deux textes dans l'ordre alphabétique de la langue affichée. */
export const compareText = (a: string, b: string, options?: Intl.CollatorOptions): number =>
  a.localeCompare(b, formatLocale(), options)

/** Texte en minuscules selon la langue affichée, pour une recherche qui ignore la casse. */
export const lowerText = (text: string): string => text.toLocaleLowerCase(formatLocale())
