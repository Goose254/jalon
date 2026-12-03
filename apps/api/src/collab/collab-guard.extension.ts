/*
 * Les contrôles de Hocuspocus qui font de chaque connexion une connexion autorisée : authentification par billet,
 * lecture seule décidée par le serveur, plafond de pages ouvertes, taille des mises à jour, présence imposée.
 * Les hooks lèvent un objet `{ code, reason }` : Hocuspocus ferme alors la connexion avec ce code.
 */

// -- Imports bibliothèques --
import type {
  Connection,
  Extension,
  Hocuspocus,
  beforeHandleAwarenessPayload,
  beforeHandleMessagePayload,
  connectedPayload,
  onAuthenticatePayload,
  onCreateDocumentPayload,
} from '@hocuspocus/server'
import { COLLAB_CLOSE, collabColorOf } from '@jalon/shared'
import type { AvatarRef } from '@jalon/shared'
import { Logger } from '@nestjs/common'

// -- Imports internes --
import type { CollabAccessService } from './collab-access.service.js'
import { imposeIdentity } from './collab-awareness.js'
import type { CollabConnections } from './collab-connections.js'
import { DocumentSizes, syncUpdateOf } from './collab-limits.js'
import type { CollabTicketService } from './collab-ticket.service.js'
import { MESSAGE_OVERHEAD_BYTES } from './collab.constants.js'
import type { CollabContext, LiveConnection, Refusal } from './collab.types.js'
import { hashToken } from '../crypto/token.js'

/** Limites et dépendances du garde ; `instance` est lue à l'usage, l'instance de Hocuspocus naissant après lui. */
export type CollabGuardOptions = {
  maxUpdateBytes: number
  maxDocumentBytes: number
  maxOpenDocuments: number
  /** Pages qu'un même compte tient ouvertes en même temps. */
  maxDocumentsPerUser: number
  tickets: CollabTicketService
  access: CollabAccessService
  connections: CollabConnections
  instance: () => Hocuspocus
  displayName: (userId: string) => Promise<string | null>
  avatar?: (userId: string) => Promise<AvatarRef>
  /** Numéro de la dernière annonce de révocation reçue. */
  sequence: () => number
  /** Réévalue une connexion qui s'est établie pendant qu'une annonce de révocation passait. */
  reevaluate: (live: LiveConnection) => Promise<void>
}

/** Code de fermeture standard d'une erreur interne du serveur. */
const INTERNAL_ERROR_CODE = 1011

const refusal = (code: number, reason: string): Refusal => ({ code, reason })

const isRefusal = (value: unknown): value is Refusal =>
  typeof value === 'object' && value !== null && 'code' in value && 'reason' in value

/** Contexte d'une écriture du serveur : aucun contrôle d'accès, il a été fait par l'appelant. */
const isDirect = (context: unknown): boolean =>
  typeof context === 'object' && context !== null && 'direct' in context

export class CollabGuardExtension implements Extension {
  readonly extensionName = 'jalon-guard'
  readonly priority = 1000
  private readonly logger = new Logger(CollabGuardExtension.name)
  private readonly sizes: DocumentSizes

  constructor(private readonly options: CollabGuardOptions) {
    this.sizes = new DocumentSizes(options.maxDocumentBytes)
  }

  /**
   * Le billet, la session de la socket et les droits du compte doivent concorder ; sinon la socket est fermée. Une
   * panne (base, Valkey) ferme la socket aussi : le client se reconnecte avec un nouveau billet.
   */
  async onAuthenticate(data: onAuthenticatePayload): Promise<CollabContext> {
    try {
      return await this.authenticate(data)
    } catch (error) {
      if (isRefusal(error)) {
        throw error
      }
      this.logger.error(error instanceof Error ? error.message : 'authentification impossible')
      const socket = this.options.connections.socketOf(data.request)
      if (socket !== undefined) {
        this.options.connections.closeSocket(socket, INTERNAL_ERROR_CODE, 'error')
      }
      throw refusal(INTERNAL_ERROR_CODE, 'error')
    }
  }

  private async authenticate(data: onAuthenticatePayload): Promise<CollabContext> {
    const { connections, tickets, access } = this.options
    const socket = connections.socketOf(data.request)
    if (socket === undefined) {
      throw refusal(COLLAB_CLOSE.unauthenticated, 'socket')
    }
    socket.socketId = data.socketId
    const fail = (code: number, reason: string): never => {
      connections.closeSocket(socket, code, reason)
      throw refusal(code, reason)
    }
    if (socket.pageId !== null && socket.pageId !== data.documentName) {
      return fail(COLLAB_CLOSE.forbidden, 'one-page-per-socket')
    }
    const grant = await tickets.consume(data.token)
    if (
      grant === null ||
      grant.userId !== socket.userId ||
      grant.sessionRef !== hashToken(socket.sessionId) ||
      grant.pageId !== data.documentName
    ) {
      return fail(COLLAB_CLOSE.unauthenticated, 'ticket')
    }
    const sequence = this.options.sequence()
    const verdict = await access.evaluate({
      userId: socket.userId,
      sessionId: socket.sessionId,
      pageId: data.documentName,
    })
    if (verdict.kind === 'closed') {
      return fail(verdict.code, verdict.reason)
    }
    const displayName = await this.options.displayName(socket.userId)
    const avatar = await this.options.avatar?.(socket.userId)
    if (displayName === null) {
      return fail(COLLAB_CLOSE.unauthenticated, 'account')
    }
    if (this.isFull(data.documentName)) {
      return fail(COLLAB_CLOSE.busy, 'too-many-open-pages')
    }
    const mine = connections.openPagesOf(socket.userId, socket)
    if (!mine.has(data.documentName) && mine.size >= this.options.maxDocumentsPerUser) {
      return fail(COLLAB_CLOSE.busy, 'too-many-user-pages')
    }
    socket.pageId = data.documentName
    data.connectionConfig.readOnly = !verdict.canEdit

    return {
      userId: socket.userId,
      sessionId: socket.sessionId,
      displayName,
      ...(avatar === undefined ? {} : { avatar }),
      color: collabColorOf(socket.userId),
      sequence,
    }
  }

  /** Enregistre la connexion pour les réévaluations ; une annonce passée pendant son ouverture la fait réévaluer. */
  async connected(data: connectedPayload<CollabContext>): Promise<void> {
    const live = this.register(data.connection, data.context, data.documentName)
    if (live !== undefined && data.context.sequence !== this.options.sequence()) {
      await this.options.reevaluate(live)
    }
  }

  /**
   * La connexion enregistrée, créée à la première demande : Hocuspocus peut traiter un message mis en file avant
   * d'appeler `connected`.
   */
  private register(
    connection: Connection<CollabContext>,
    context: CollabContext,
    pageId: string,
  ): LiveConnection | undefined {
    const { connections } = this.options
    const known = connections.get(connection)
    if (known !== undefined) {
      return known
    }
    const socket = connections.socketOf(connection.request)
    if (socket === undefined) {
      return undefined
    }
    const live: LiveConnection = {
      connection,
      socket,
      userId: context.userId,
      sessionId: context.sessionId,
      pageId,
      readOnly: connection.readOnly,
      closing: false,
    }
    connections.add(live)
    connection.onClose(() => connections.remove(connection))

    return live
  }

  /** Refuse la page quand le plafond de pages ouvertes est atteint (hors écriture du serveur) ; ferme la socket. */
  onCreateDocument(data: onCreateDocumentPayload): Promise<void> {
    if (!isDirect(data.context)) {
      const instance = this.options.instance()
      if (
        instance.documents.size + instance.loadingDocuments.size >
        this.options.maxOpenDocuments
      ) {
        const socket = this.options.connections.socketById(data.socketId)
        if (socket !== undefined) {
          this.options.connections.closeSocket(socket, COLLAB_CLOSE.busy, 'too-many-open-pages')
        }

        return Promise.reject(refusal(COLLAB_CLOSE.busy, 'too-many-open-pages'))
      }
    }

    return Promise.resolve()
  }

  /** Une connexion révoquée n'applique plus rien ; une mise à jour ou un document trop gros ferme la connexion. */
  beforeHandleMessage(data: beforeHandleMessagePayload<CollabContext>): Promise<void> {
    const live = this.register(data.connection, data.context, data.documentName)
    if (live === undefined || live.closing) {
      return this.refuse(data.connection, COLLAB_CLOSE.forbidden, 'revoked')
    }
    const { maxUpdateBytes } = this.options
    if (data.update.byteLength > maxUpdateBytes + MESSAGE_OVERHEAD_BYTES) {
      return this.refuse(data.connection, COLLAB_CLOSE.tooLarge, 'update-too-large')
    }
    const update = syncUpdateOf(data.update)
    if (update === null || data.connection.readOnly) {
      return Promise.resolve()
    }
    if (update.byteLength > maxUpdateBytes) {
      return this.refuse(data.connection, COLLAB_CLOSE.tooLarge, 'update-too-large')
    }
    if (this.sizes.exceeds(data.document, update)) {
      return this.refuse(data.connection, COLLAB_CLOSE.tooLarge, 'document-too-large')
    }

    return Promise.resolve()
  }

  /** Refuse le message : Hocuspocus retire la connexion du document, et la socket se ferme avec ce code. */
  private refuse(
    connection: Connection<CollabContext>,
    code: number,
    reason: string,
  ): Promise<never> {
    const socket = this.options.connections.socketOf(connection.request)
    if (socket !== undefined) {
      this.options.connections.closeSocket(socket, code, reason)
    }

    return Promise.reject(refusal(code, reason))
  }

  /** L'identité vient de l'authentification, jamais du client. */
  beforeHandleAwareness(data: beforeHandleAwarenessPayload<CollabContext>): Promise<void> {
    if (data.connection !== undefined && data.context !== undefined) {
      imposeIdentity(data.document, data.connection, data.context, data.states, data.removedClients)
    }

    return Promise.resolve()
  }

  private isFull(documentName: string): boolean {
    const instance = this.options.instance()
    if (instance.documents.has(documentName) || instance.loadingDocuments.has(documentName)) {
      return false
    }

    return instance.documents.size + instance.loadingDocuments.size >= this.options.maxOpenDocuments
  }
}
