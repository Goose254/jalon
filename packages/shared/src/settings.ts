/*
 * Réglages de l'instance modifiables depuis l'interface : clés, formes validées et vues partagées entre l'API et
 * l'interface. Les secrets n'ont pas de forme ici : ils ne sortent jamais du serveur, une vue ne dit que s'ils sont posés.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

import { DEFAULT_LANGUAGE, languageSchema } from './language.js'
import type { Language } from './language.js'

/** Réglages généraux : nom, fuseau horaire, format de date et langue par défaut des courriels et de l'interface. */
export const DATE_FORMATS = ['long', 'medium', 'short'] as const

export type DateFormat = (typeof DATE_FORMATS)[number]

/** Modes de chiffrement du serveur de courrier : aucun, STARTTLS exigé, TLS d'emblée. */
export const MAIL_SECURITIES = ['none', 'starttls', 'tls'] as const

export type MailSecurity = (typeof MAIL_SECURITIES)[number]

const noControl = (value: string): boolean =>
  [...value].every((char) => {
    const code = char.codePointAt(0) ?? 0

    return code > 31 && code !== 127
  })

/** Un fuseau horaire IANA que l'environnement d'exécution connaît. */
export const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('fr-FR', { timeZone: value })

    return value !== ''
  } catch {
    return false
  }
}

const HOST_PATTERN = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$|^\[[0-9A-Fa-f:.]{2,45}\]$/

/**
 * Courriel entrant : TLS d'emblée ou STARTTLS exigé, jamais en clair. Après traitement, un message est déplacé (et lu)
 * ou supprimé.
 */
export const MAIL_IN_SECURITIES = ['tls', 'starttls'] as const

export type MailInSecurity = (typeof MAIL_IN_SECURITIES)[number]

export const MAIL_IN_AFTER = ['move', 'delete'] as const

export type MailInAfter = (typeof MAIL_IN_AFTER)[number]

/**
 * Longueur maximale de la partie locale de l'adresse de base : une adresse de réponse y ajoute `+r.` et un jeton de
 * 47 caractères, et une partie locale ne dépasse pas 64 caractères.
 */
export const MAIL_IN_LOCAL_MAX = 14

/** Nom de dossier IMAP : sans caractère de contrôle ni joker. */
const mailFolder = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(noControl)
  .refine((value) => !/[*%"\\]/.test(value))

const sender = z
  .string()
  .trim()
  .max(100)
  .refine(noControl)
  .refine((value) => !/[<>"]/.test(value))

// -- Formes des réglages non secrets, une par clé --

export const settingSchemas = {
  'instance.name': z.string().trim().min(1).max(60).refine(noControl),
  'instance.timezone': z.string().trim().min(1).max(64).refine(isTimeZone),
  'instance.dateFormat': z.enum(DATE_FORMATS),
  'instance.language': languageSchema,
  'mail.host': z.string().trim().min(1).max(253).regex(HOST_PATTERN),
  'mail.port': z.number().int().min(1).max(65535),
  'mail.security': z.enum(MAIL_SECURITIES),
  'mail.user': z.string().trim().min(1).max(200).refine(noControl),
  'mail.fromName': sender,
  'mail.fromAddress': z.email().max(254),
  'oidc.issuer': z.url({ protocol: /^https?$/ }).max(500),
  'oidc.clientId': z.string().trim().min(1).max(500).refine(noControl),
  'oidc.buttonLabel': z.string().trim().min(1).max(40).refine(noControl),
  'oidc.accessRequests': z.boolean(),
  'guests.enabled': z.boolean(),
  'mailIn.enabled': z.boolean(),
  'mailIn.host': z.string().trim().min(1).max(253).regex(HOST_PATTERN),
  'mailIn.port': z.number().int().min(1).max(65535),
  'mailIn.security': z.enum(MAIL_IN_SECURITIES),
  'mailIn.user': z.string().trim().min(1).max(200).refine(noControl),
  'mailIn.folder': mailFolder,
  'mailIn.address': z
    .email()
    .max(254)
    .refine((value) => (value.split('@')[0] ?? '').length <= MAIL_IN_LOCAL_MAX)
    .refine((value) => !(value.split('@')[0] ?? '').includes('+')),
  'mailIn.authservId': z
    .string()
    .trim()
    .min(1)
    .max(253)
    .regex(/^[A-Za-z0-9._-]+$/),
  'mailIn.intervalMinutes': z.number().int().min(1).max(15),
  'mailIn.afterProcessing': z.enum(MAIL_IN_AFTER),
  'mailIn.processedFolder': mailFolder,
} as const

/** Réglages qui se chiffrent au repos et ne sont jamais renvoyés. */
export const SECRET_SETTING_KEYS = [
  'mail.password',
  'oidc.clientSecret',
  'mailIn.password',
] as const

export type SecretSettingKey = (typeof SECRET_SETTING_KEYS)[number]

export type PlainSettingKey = keyof typeof settingSchemas

export type SettingKey = PlainSettingKey | SecretSettingKey

/** Forme d'un secret à l'écriture : non vide, sans plus. */
export const secretSchema = z.string().min(1).max(500)

export type SettingValues = { [K in PlainSettingKey]: z.infer<(typeof settingSchemas)[K]> }

/** Valeur d'un réglage quand ni l'environnement ni la base n'en portent. */
export const SETTING_DEFAULTS = {
  'instance.name': 'Jalon',
  'instance.timezone': 'Europe/Paris',
  'instance.dateFormat': 'long',
  'instance.language': DEFAULT_LANGUAGE,
  'oidc.buttonLabel': 'GitLab',
  'oidc.accessRequests': true,
  'guests.enabled': false,
  'mailIn.enabled': false,
  'mailIn.port': 993,
  'mailIn.security': 'tls',
  'mailIn.folder': 'INBOX',
  'mailIn.intervalMinutes': 5,
  'mailIn.afterProcessing': 'move',
  'mailIn.processedFolder': 'Jalon',
} as const satisfies Partial<SettingValues>

export const isPlainSettingKey = (key: string): key is PlainSettingKey =>
  Object.hasOwn(settingSchemas, key)

export const isSecretSettingKey = (key: string): key is SecretSettingKey =>
  (SECRET_SETTING_KEYS as readonly string[]).includes(key)

// -- Formes des écritures par section --

export const generalSettingsSchema = z.object({
  name: settingSchemas['instance.name'],
  timezone: settingSchemas['instance.timezone'],
  dateFormat: settingSchemas['instance.dateFormat'],
  /** Absente : la langue par défaut reste celle qui est enregistrée. */
  language: settingSchemas['instance.language'].optional(),
})

export type GeneralSettingsInput = z.infer<typeof generalSettingsSchema>

/** Mot de passe : absent, inchangé ; `null`, effacé ; une chaîne, remplacé. */
export const mailSettingsSchema = z.object({
  host: settingSchemas['mail.host'],
  port: settingSchemas['mail.port'],
  security: settingSchemas['mail.security'],
  user: settingSchemas['mail.user'].nullable(),
  password: secretSchema.nullable().optional(),
  fromName: settingSchemas['mail.fromName'],
  fromAddress: settingSchemas['mail.fromAddress'],
})

export type MailSettingsInput = z.infer<typeof mailSettingsSchema>

/** Secret du client : absent, inchangé ; une chaîne, remplacé. */
export const oidcSettingsSchema = z.object({
  issuer: settingSchemas['oidc.issuer'],
  clientId: settingSchemas['oidc.clientId'],
  clientSecret: secretSchema.optional(),
  buttonLabel: settingSchemas['oidc.buttonLabel'],
  accessRequests: settingSchemas['oidc.accessRequests'],
})

export type OidcSettingsInput = z.infer<typeof oidcSettingsSchema>

/** Les deux sections qui s'enregistrent chacune d'un coup ; la dernière, en lecture seule, ne s'écrit pas. */
export const SETTINGS_SECTIONS = ['general', 'mail', 'sso'] as const

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

// -- Vues --

export type SettingSource = 'environment' | 'database' | 'default' | 'unset'

/** Une valeur lisible, d'où elle vient, et si elle est verrouillée par la configuration du serveur. */
export type SettingView<T> = { value: T; source: SettingSource; locked: boolean }

/** Un secret : jamais sa valeur, seulement s'il est posé et depuis quand (`null` pour un secret de l'environnement). */
export type SecretView = {
  set: boolean
  setAt: string | null
  source: SettingSource
  locked: boolean
}

export type GeneralSettingsView = {
  name: SettingView<string>
  timezone: SettingView<string>
  dateFormat: SettingView<DateFormat>
  language: SettingView<Language>
}

export type MailSettingsView = {
  configured: boolean
  host: SettingView<string | null>
  port: SettingView<number | null>
  security: SettingView<MailSecurity | null>
  user: SettingView<string | null>
  password: SecretView
  fromName: SettingView<string | null>
  fromAddress: SettingView<string | null>
}

export type SsoSettingsView = {
  configured: boolean
  issuer: SettingView<string | null>
  clientId: SettingView<string | null>
  clientSecret: SecretView
  buttonLabel: SettingView<string>
  accessRequests: SettingView<boolean>
  callbackUrl: string
}

/** Une valeur de l'environnement affichée en lecture seule, avec son unité pour la mise en forme. */
export type EnvironmentItem = {
  name: string
  value: string
  unit: 'ms' | 'bytes' | 'count' | 'text'
}

export type EnvironmentView = {
  appOrigin: string
  nodeEnv: string
  items: EnvironmentItem[]
}

export type SettingsView = {
  general: GeneralSettingsView
  mail: MailSettingsView
  sso: SsoSettingsView
  environment: EnvironmentView
}

/** Classes de résultat d'un essai de courrier : jamais le texte d'un serveur. */
export const MAIL_TEST_RESULTS = [
  'delivered',
  'not_configured',
  'address_refused',
  'unreachable',
  'timeout',
  'tls_failed',
  'auth_failed',
  'rejected',
  'failed',
] as const

export type MailTestResult = (typeof MAIL_TEST_RESULTS)[number]

/** Classes de résultat d'un essai de la connexion unique. */
export const OIDC_TEST_RESULTS = [
  'ok',
  'not_configured',
  'address_refused',
  'unreachable',
  'timeout',
  'invalid_document',
  'origin_mismatch',
  'https_required',
] as const

export type OidcTestResult = (typeof OIDC_TEST_RESULTS)[number]

/**
 * Réponse publique sur l'instance : sa configuration ou non, et ce que l'interface lit pour s'habiller, dont la langue
 * des écrans hors connexion et des nouveaux comptes.
 */
export type InstanceInfo =
  | { configured: false }
  | {
      configured: true
      name: string
      timezone: string
      dateFormat: DateFormat
      language: Language
    }

/** Résultat d'un diagnostic de l'écran d'installation : une ligne par contrôle. */
export const CHECK_STATUSES = ['ok', 'warning', 'failure'] as const

export type CheckStatus = (typeof CHECK_STATUSES)[number]

export const SETUP_CHECK_IDS = [
  'origin',
  'https',
  'encryptionKey',
  'mail',
  'migrations',
  'attachments',
  'clock',
] as const

export type SetupCheckId = (typeof SETUP_CHECK_IDS)[number]

export type SetupCheck = { id: SetupCheckId; status: CheckStatus }

/** État de l'installation lu par l'écran : diagnostics, et ce qui est déjà fait (reprise après un rechargement). */
export type SetupState = {
  checks: SetupCheck[]
  serverTime: string
  appOrigin: string
  instance: {
    name: string
    timezone: string
    dateFormat: DateFormat
    language: Language
    saved: boolean
  }
  mail: { configured: boolean; fromEnvironment: boolean }
  administratorPending: boolean
}

export const SETUP_TOKEN_HEADER = 'x-jalon-setup'
