/*
 * Catalogue des textes du serveur par langue, et leur remplissage. Un texte reçu par une personne suit toujours la
 * langue de cette personne, jamais celle de qui a causé l'envoi.
 */

// -- Imports bibliothèques --
import { DEFAULT_LANGUAGE, LANGUAGE_LOCALES, isLanguage } from '@jalon/shared'
import type { Language } from '@jalon/shared'

// -- Imports internes --
import { en } from './messages.en.js'
import { fr } from './messages.fr.js'
import type { Messages } from './messages.fr.js'

export type { Messages }

export const MESSAGES: Record<Language, Messages> = { fr, en }

/** Le catalogue d'une langue ; une valeur inconnue (colonne lue telle quelle) donne le français. */
export const messagesFor = (language: unknown): Messages =>
  isLanguage(language) ? MESSAGES[language] : MESSAGES[DEFAULT_LANGUAGE]

/** Locale des dates d'une langue. */
export const localeFor = (language: Language): string => LANGUAGE_LOCALES[language]

/**
 * Remplace chaque `{nom}` par sa valeur, en une seule passe : une valeur qui contient elle-même des accolades (un
 * titre de ticket) reste telle quelle. Une variable sans valeur reste visible plutôt que de disparaître.
 */
export const fill = (template: string, values: Readonly<Record<string, string>>): string =>
  template.replace(/\{(\w+)\}/g, (match: string, name: string): string => values[name] ?? match)
