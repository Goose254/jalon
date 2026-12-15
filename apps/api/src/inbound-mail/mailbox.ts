/*
 * La boîte relevée, derrière une interface : l'application l'ouvre en IMAP, les tests la remplacent par une boîte en
 * mémoire. Une session ne voit que le dossier réglé et ne lit que des messages non lus.
 */

// -- Imports bibliothèques --
import type { InboundTestResult, MailInAfter, MailInSecurity } from '@jalon/shared'

// -- Imports internes --
import { AddressRefusal } from '../outbound/address-policy.js'

/** Taille maximale d'un message lu : au-delà, la relève le refuse sans le télécharger. */
export const MESSAGE_MAX_BYTES = 10 * 1024 * 1024

/** Ce que la relève lit des réglages : tout est posé, sans quoi elle ne tourne pas. */
export type InboundMailConfig = {
  host: string
  port: number
  security: MailInSecurity
  user: string
  password: string
  folder: string
  address: string
  authservId: string
  intervalMinutes: number
  afterProcessing: MailInAfter
  processedFolder: string
}

/** Un message non lu : son identifiant dans le dossier et sa taille annoncée par le serveur. */
export type MailboxEntry = { uid: number; size: number }

export type MailboxSession = {
  /** Validité des UID du dossier ouvert : un UID ne désigne le même message que sous la même validité. */
  readonly uidValidity: string
  /** Nombre de messages et de non lus du dossier. */
  status(): Promise<{ messages: number; unseen: number }>
  /** Les `limit` plus anciens messages non lus, avec leur taille, sans rien télécharger. */
  unseen(limit: number): Promise<MailboxEntry[]>
  /** Les en-têtes seuls, sans marquer le message lu ; ce que lit la porte avant tout téléchargement. */
  headers(uid: number): Promise<Buffer>
  /** Le message entier, sans le marquer lu. */
  source(uid: number): Promise<Buffer>
  /** Après traitement : lu et déplacé dans `processedFolder`, ou supprimé. */
  finish(uid: number): Promise<void>
  /** Mis de côté après trop d'échecs : lu et marqué, laissé dans le dossier pour qu'une personne le voie. */
  setAside(uid: number): Promise<void>
  close(): Promise<void>
}

export type MailboxOpener = (config: InboundMailConfig) => Promise<MailboxSession>

/** Jeton d'injection de l'ouverture des sessions ; remplaçable dans les tests. */
export const MAILBOX_OPENER = Symbol('MAILBOX_OPENER')

const TLS_FAILURES = new Set([
  'ClosedAfterConnectTLS',
  'UPGRADE_TIMEOUT',
  'STARTTLS_INJECTION',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'CERT_HAS_EXPIRED',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'ERR_TLS_CERT_ALTNAME_INVALID',
])

const UNREACHABLE = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EAI_AGAIN',
  'NoConnection',
  'EConnectionClosed',
  'ClosedAfterConnectText',
])

/** Ramène un échec à une classe, jamais au texte de l'erreur, qui peut citer le serveur ou le compte. */
export const classifyMailboxFailure = (error: unknown): InboundTestResult => {
  if (error instanceof AddressRefusal) {
    return 'address_refused'
  }
  if (error instanceof MailboxFolderMissing) {
    return 'folder_missing'
  }
  const record =
    typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {}
  const code = typeof record['code'] === 'string' ? record['code'] : ''
  if (
    record['authenticationFailed'] === true ||
    record['serverResponseCode'] === 'AUTHENTICATIONFAILED'
  ) {
    return 'auth_failed'
  }
  if (record['serverResponseCode'] === 'NONEXISTENT') {
    return 'folder_missing'
  }
  if (['CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'ETIMEOUT', 'ETIMEDOUT'].includes(code)) {
    return 'timeout'
  }
  if (
    record['tlsFailed'] === true ||
    TLS_FAILURES.has(code) ||
    code.startsWith('ERR_SSL') ||
    code.startsWith('ERR_TLS')
  ) {
    return 'tls_failed'
  }

  return UNREACHABLE.has(code) ? 'unreachable' : 'failed'
}

/** Le dossier réglé n'existe pas sur le serveur. */
export class MailboxFolderMissing extends Error {
  constructor() {
    super('dossier absent')
    this.name = 'MailboxFolderMissing'
  }
}
