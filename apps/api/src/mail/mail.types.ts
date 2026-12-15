// -- Imports bibliothèques --
import type { Language, MailTestResult } from '@jalon/shared'

// -- Imports internes --
import type { Messages } from '../i18n/messages.js'

/** Courriel en texte brut, sans l'expéditeur : celui-ci vient de la configuration. */
export type MailContent = {
  to: string
  subject: string
  text: string
  /** Adresse de réponse : celle du courriel entrant, pour qu'une réponse devienne un commentaire. */
  replyTo?: string
  headers?: Record<string, string>
}

/** Envoi effectif d'un courriel ; remplaçable dans les tests. */
export type MailTransport = {
  send(message: MailContent & { from: string }): Promise<void>
  /** Absent : le transport est toujours prêt (un transport de test). Faux : aucun serveur de courrier n'est réglé. */
  configured?(): Promise<boolean>
  /** Classe d'un échec d'envoi ; absent : `failed`. */
  classify?(error: unknown): MailTestResult
}

/** Jeton d'injection du transport ; celui de l'application lit les réglages à chaque envoi. */
export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT')

/**
 * Ce que les courriels reprennent des réglages et de la personne destinataire : le nom de l'instance, sa langue et ses
 * textes, le format des dates et l'adresse des préférences.
 */
export type MailContext = {
  instanceName: string
  language: Language
  messages: Messages
  formatDate: (date: Date) => string
  /** Page des préférences de notification : le pied de chaque courriel envoyé à une personne qui a un compte. */
  preferencesUrl: string
}

/** Fuseau, format de date et langue de la personne destinataire ; absents : ceux de l'instance. */
export type DatePreferences = {
  timeZone?: string | null
  dateFormat?: 'long' | 'medium' | 'short' | null
  language?: Language | null
}
