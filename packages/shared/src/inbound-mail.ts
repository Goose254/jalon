/*
 * Courriel entrant : la relève d'une boîte IMAP qui transforme un message en ticket, ou une réponse à une notification
 * en commentaire. Formes partagées des réglages de l'instance, de ceux d'un projet et du journal des messages reçus.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

import { secretSchema, settingSchemas } from './settings.js'
import type { MailInAfter, MailInSecurity, SecretView, SettingView } from './settings.js'

/** Mot de passe : absent, inchangé ; une chaîne, remplacé. Le dossier de destination ne sert qu'au déplacement. */
export const inboundMailSettingsSchema = z.object({
  enabled: settingSchemas['mailIn.enabled'],
  host: settingSchemas['mailIn.host'],
  port: settingSchemas['mailIn.port'],
  security: settingSchemas['mailIn.security'],
  user: settingSchemas['mailIn.user'],
  password: secretSchema.optional(),
  folder: settingSchemas['mailIn.folder'],
  address: settingSchemas['mailIn.address'],
  authservId: settingSchemas['mailIn.authservId'],
  intervalMinutes: settingSchemas['mailIn.intervalMinutes'],
  afterProcessing: settingSchemas['mailIn.afterProcessing'],
  processedFolder: settingSchemas['mailIn.processedFolder'],
})

export type InboundMailSettingsInput = z.infer<typeof inboundMailSettingsSchema>

/** Classes de résultat d'une relève ou d'un essai de connexion : jamais le texte d'un serveur. */
export const INBOUND_TEST_RESULTS = [
  'ok',
  'not_configured',
  'address_refused',
  'unreachable',
  'timeout',
  'tls_failed',
  'auth_failed',
  'folder_missing',
  'failed',
] as const

export type InboundTestResult = (typeof INBOUND_TEST_RESULTS)[number]

/** La dernière relève : sa date, son résultat et le nombre de messages traités. */
export type InboundPollView = {
  at: string
  result: InboundTestResult
  processed: number
}

export type InboundMailSettingsView = {
  /** Vrai quand serveur, compte, mot de passe, adresse et serveur d'authentification de confiance sont posés. */
  configured: boolean
  enabled: SettingView<boolean>
  host: SettingView<string | null>
  port: SettingView<number>
  security: SettingView<MailInSecurity>
  user: SettingView<string | null>
  password: SecretView
  folder: SettingView<string>
  address: SettingView<string | null>
  authservId: SettingView<string | null>
  intervalMinutes: SettingView<number>
  afterProcessing: SettingView<MailInAfter>
  processedFolder: SettingView<string>
  lastPoll: InboundPollView | null
}

/** Motifs de refus d'un message, inscrits au journal. */
export const INBOUND_REFUSALS = [
  'malformed',
  'duplicate',
  'interrupted',
  'auto_submitted',
  'bulk',
  'mailing_list',
  'null_sender',
  'own_mail',
  'no_target',
  'ambiguous_target',
  'auth_missing',
  'dmarc_failed',
  'from_invalid',
  'unknown_sender',
  'account_ineligible',
  'unknown_token',
  'project_disabled',
  'token_invalid',
  'token_expired',
  'issue_missing',
  'issue_archived',
  'no_permission',
  'too_large',
  'empty_body',
  'rate_limited',
] as const

export type InboundRefusal = (typeof INBOUND_REFUSALS)[number]

export const INBOUND_OUTCOMES = ['accepted', 'refused', 'failed'] as const

export type InboundOutcome = (typeof INBOUND_OUTCOMES)[number]

/**
 * Une ligne du journal : l'adresse n'est gardée que pour un message accepté ou venu d'un compte connu ; pour un
 * expéditeur inconnu, seul son domaine. Ni sujet ni corps.
 */
export type InboundLogEntry = {
  id: string
  at: string
  sender: string | null
  senderDomain: string | null
  kind: 'ticket' | 'reply' | null
  project: { id: string; key: string; name: string } | null
  issue: { key: string; number: number } | null
  outcome: InboundOutcome
  reason: InboundRefusal | null
}

export type InboundLogPage = { entries: InboundLogEntry[]; nextCursor: string | null }

// -- Réglages d'un projet --

export const projectMailSettingsSchema = z.object({
  enabled: z.boolean(),
  /** Nul : le type par défaut du projet. */
  typeId: z.uuid().nullable(),
  applyTemplate: z.boolean(),
})

export type ProjectMailSettingsInput = z.infer<typeof projectMailSettingsSchema>

/**
 * Réglages du courriel d'un projet. `address` est nulle tant que l'instance n'a pas d'adresse de base ; `instanceEnabled`
 * dit si la relève tourne.
 */
export type ProjectMailView = {
  enabled: boolean
  address: string | null
  typeId: string | null
  applyTemplate: boolean
  instanceEnabled: boolean
}
