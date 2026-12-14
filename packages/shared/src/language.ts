/*
 * Langues de l'interface et des textes que le serveur écrit pour une personne. Le français est la langue d'origine :
 * une personne ou une instance qui n'a rien choisi le garde.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

export const LANGUAGES = ['fr', 'en'] as const

export type Language = (typeof LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'fr'

/** Nom de chaque langue dans cette langue même : un choix se lit quelle que soit la langue affichée. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  fr: 'Français',
  en: 'English',
}

/** Locale des dates et des nombres : l'anglais suit l'ordre jour-mois, l'horloge sur 24 h et la semaine du lundi. */
export const LANGUAGE_LOCALES: Record<Language, string> = {
  fr: 'fr-FR',
  en: 'en-GB',
}

export const languageSchema = z.enum(LANGUAGES)

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value)
