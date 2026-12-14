/*
 * Profil et préférences d'une personne : listes fermées, bornes et règles de validation partagées entre l'API et
 * l'interface. Aucune valeur libre n'y circule pour la couleur, le thème ou la page de départ.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

import type { Language } from './language.js'
import { DATE_FORMATS, isTimeZone } from './settings.js'

/** Couleurs d'avatar proposées : des noms de la palette du thème, jamais une valeur hexadécimale. */
export const AVATAR_COLORS = ['info', 'accent', 'ok', 'warn', 'danger', 'neutral'] as const

export type AvatarColor = (typeof AVATAR_COLORS)[number]

/** Thème de l'interface : clair, sombre, ou celui du système. */
export const THEME_PREFERENCES = ['light', 'dark', 'auto'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]

/** Taille du texte de l'interface : petit, normal, grand, très grand. */
export const FONT_SCALES = ['small', 'normal', 'large', 'xlarge'] as const

export type FontScale = (typeof FONT_SCALES)[number]

/** Densité des espacements de l'interface : compacte, normale, aérée. */
export const DENSITIES = ['compact', 'normal', 'airy'] as const

export type Density = (typeof DENSITIES)[number]

/** Page affichée après la connexion. */
export const START_PAGES = ['home', 'projects', 'my_tickets', 'last_project'] as const

export type StartPage = (typeof START_PAGES)[number]

/** Onglet qui s'ouvre à l'entrée d'un projet, dans l'ordre de la barre des onglets. */
export const PROJECT_ENTRY_TABS = [
  'tickets',
  'board',
  'backlog',
  'planning',
  'documents',
  'reports',
  'overview',
] as const

export type ProjectEntryTab = (typeof PROJECT_ENTRY_TABS)[number]

/** Onglet d'ouverture d'un projet qui n'en a pas choisi : le tableau, la vue de ce qui reste à faire. */
export const DEFAULT_PROJECT_ENTRY_TAB: ProjectEntryTab = 'board'

/** Préférence d'une personne : un onglet précis, ou `project` pour suivre l'onglet choisi par chaque projet. */
export const PROJECT_ENTRY_PREFERENCES = ['project', ...PROJECT_ENTRY_TABS] as const

export type ProjectEntryPreference = (typeof PROJECT_ENTRY_PREFERENCES)[number]

/** Préférence d'un compte qui n'a rien choisi : l'onglet du projet. */
export const DEFAULT_PROJECT_ENTRY_PREFERENCE: ProjectEntryPreference = 'project'

/** Événements qui peuvent notifier une personne, avec leur réglage d'origine : dans l'application, et par courriel. */
export const NOTIFICATION_PREFERENCE_KINDS = [
  'assigned',
  'mentioned',
  'comment',
  'status_changed',
  'automation',
  'page_mentioned',
] as const

export type NotificationPreferenceKind = (typeof NOTIFICATION_PREFERENCE_KINDS)[number]

/** Réglage d'un événement : dans l'application et par courriel. */
export type ChannelPreference = { inApp: boolean; email: boolean }

/** Réglages d'origine : ceux d'avant les préférences (courriel pour une attribution et une mention seulement). */
export const DEFAULT_NOTIFICATION_PREFERENCES: Record<
  NotificationPreferenceKind,
  ChannelPreference
> = {
  assigned: { inApp: true, email: true },
  mentioned: { inApp: true, email: true },
  comment: { inApp: true, email: false },
  status_changed: { inApp: true, email: false },
  automation: { inApp: true, email: false },
  page_mentioned: { inApp: true, email: true },
}

/** Heure locale de l'instance à laquelle part le résumé quotidien. */
export const DIGEST_HOUR = 8

/** Durée de validité du lien de confirmation d'un changement d'adresse, en minutes. */
export const EMAIL_CHANGE_TTL_MINUTES = 60

// Pas de caractère de contrôle, de séparateur de ligne ni de contrôle bidirectionnel : un nom s'affiche tel quel
// partout (listes, courriels, journal) et ne doit pas pouvoir déguiser son voisinage.
const FORBIDDEN_CHARACTERS: RegExp = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u

/** Texte d'un nom ou d'un intitulé : rogné, sans caractère de contrôle ni bidirectionnel, de `max` caractères au plus. */
const personText = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value: string): boolean => !FORBIDDEN_CHARACTERS.test(value))

export const PROFILE_LIMITS = { name: 80, displayName: 100, jobTitle: 80 } as const

export const firstNameSchema = personText(PROFILE_LIMITS.name).min(1)
export const lastNameSchema = personText(PROFILE_LIMITS.name)
export const preferredNameSchema = personText(PROFILE_LIMITS.displayName)
export const jobTitleSchema = personText(PROFILE_LIMITS.jobTitle)

/** Nom d'affichage : le nom choisi, sinon « prénom nom ». */
export const composeDisplayName = (
  firstName: string,
  lastName: string,
  preferredName: string | null,
): string => {
  const preferred: string = (preferredName ?? '').trim()

  return preferred === '' ? `${firstName} ${lastName}`.trim() : preferred
}

export const avatarColorSchema = z.enum(AVATAR_COLORS)
export const themeSchema = z.enum(THEME_PREFERENCES)
export const startPageSchema = z.enum(START_PAGES)
export const projectEntryTabSchema = z.enum(PROJECT_ENTRY_TABS)
export const projectEntryPreferenceSchema = z.enum(PROJECT_ENTRY_PREFERENCES)
export const fontScaleSchema = z.enum(FONT_SCALES)
export const densitySchema = z.enum(DENSITIES)
export const dateFormatSchema = z.enum(DATE_FORMATS)
export const timeZoneSchema = z.string().trim().min(1).max(64).refine(isTimeZone)

/**
 * Préférences d'affichage d'une personne ; `null` reprend le réglage de l'instance, et pour le thème, la taille du
 * texte, la densité et les raccourcis clavier, le choix local du navigateur.
 */
export type DisplayPreferences = {
  timeZone: string | null
  dateFormat: (typeof DATE_FORMATS)[number] | null
  theme: ThemePreference | null
  startPage: StartPage
  projectEntryTab: ProjectEntryPreference
  fontScale: FontScale | null
  density: Density | null
  shortcutsEnabled: boolean | null
  /** Langue de l'interface et des courriels reçus ; jamais nulle, un compte qui n'a rien choisi garde la sienne. */
  language: Language
}
