/*
 * Le serveur de co-édition : une instance de Hocuspocus dans le processus de l'API, dont les extensions portent les
 * contrôles et le stockage, et le câblage des sockets que la passerelle lui remet. Aucun autre code ne crée de
 * document collaboratif : toute écriture du contenu d'une page passe par lui.
 */

// -- Imports bibliothèques --
import { Hocuspocus } from '@hocuspocus/server'
import { Inject, Injectable } from '@nestjs/common'
import type { RawData, WebSocket } from 'ws'

// -- Imports internes --
import { CollabAccessService } from './collab-access.service.js'
import { CollabConnections } from './collab-connections.js'
import { CollabGuardExtension } from './collab-guard.extension.js'
import { CollabRevocationService } from './collab-revocation.service.js'
import { CollabStorageExtension } from './collab-storage.extension.js'
import { CollabTicketService } from './collab-ticket.service.js'
import { CollabVersionExtension } from './collab-version.extension.js'
import { CollabVersionRepo } from './collab-version.repo.js'
import {
  CONNECTION_TIMEOUT_MS,
  PING_INTERVAL_MS,
  SHUTDOWN_SOCKET_GRACE_MS,
  SHUTDOWN_STORE_TIMEOUT_MS,
} from './collab.constants.js'
import { CollabRepo } from './collab.repo.js'
import type { LiveSocket } from './collab.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'

/** Octets d'un message reçu, copiés : Hocuspocus ne doit pas partager le tampon de la socket. */
const bytesOf = (data: RawData): Uint8Array =>
  new Uint8Array(Array.isArray(data) ? Buffer.concat(data) : data)

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

@Injectable()
export class CollabServer {
  readonly hocuspocus: Hocuspocus
  readonly storage: CollabStorageExtension
  readonly versions: CollabVersionExtension

  constructor(
    @Inject(APP_CONFIG) config: Env,
    repo: CollabRepo,
    versionRepo: CollabVersionRepo,
    tickets: CollabTicketService,
    access: CollabAccessService,
    private readonly connections: CollabConnections,
    private readonly revocation: CollabRevocationService,
    events: DomainEvents,
  ) {
    this.storage = new CollabStorageExtension(repo, (pageId, editorId) =>
      events.emit({
        name: 'page.updated',
        pageId,
        actor: editorId === null ? null : { kind: 'user', id: editorId },
      }),
    )
    this.versions = new CollabVersionExtension(versionRepo, config.PAGE_VERSION_IDLE_MS)
    this.hocuspocus = new Hocuspocus({
      quiet: true,
      timeout: CONNECTION_TIMEOUT_MS,
      debounce: config.COLLAB_STORE_DELAY_MS,
      maxDebounce: config.COLLAB_STORE_DELAY_MS * 4,
      unloadImmediately: true,
      maxPendingDocuments: 1,
      maxUnauthenticatedQueueMessages: 50,
      maxUnauthenticatedQueueSize: 256 * 1024,
      extensions: [
        new CollabGuardExtension({
          maxUpdateBytes: config.COLLAB_MAX_UPDATE_BYTES,
          maxDocumentBytes: config.COLLAB_MAX_DOCUMENT_BYTES,
          maxOpenDocuments: config.COLLAB_MAX_OPEN_DOCUMENTS,
          maxDocumentsPerUser: config.COLLAB_MAX_DOCUMENTS_PER_USER,
          tickets,
          access,
          connections,
          instance: () => this.hocuspocus,
          displayName: (userId) => repo.displayName(userId),
          sequence: () => revocation.sequence,
          reevaluate: (live) => revocation.reevaluate(live),
        }),
        this.storage,
        this.versions,
      ],
    })
  }

  /** Remet une socket ouverte à Hocuspocus : messages, réponses aux pings, fermeture. */
  attach(ws: WebSocket, request: Request, socket: LiveSocket): void {
    const handler = this.hocuspocus.handleConnection(ws, request)
    socket.detach = (code, reason) => handler.handleClose({ code, reason })
    const ping = setInterval(() => {
      if (ws.readyState === ws.OPEN) {
        ws.ping()
      }
    }, PING_INTERVAL_MS)
    ping.unref()
    ws.on('pong', () => handler.touch())
    ws.on('message', (data) => handler.handleMessage(bytesOf(data)))
    ws.on('error', () => undefined)
    ws.on('close', (code, reason) => {
      clearInterval(ping)
      this.connections.removeSocket(socket)
      handler.handleClose({ code, reason: reason.toString() })
    })
  }

  /**
   * Arrêt : plus de réévaluation, toutes les sockets fermées, chaque page ouverte enregistrée puis déchargée. Les
   * sockets qui ne répondent pas à la fermeture sont coupées après un court délai.
   */
  async shutdown(): Promise<void> {
    await this.revocation.stop()
    const sockets = this.connections.allSockets()
    for (const socket of sockets) {
      this.connections.closeSocket(socket, 1001, 'shutdown')
      socket.detach(1001, 'shutdown')
    }
    const deadline = Date.now() + SHUTDOWN_STORE_TIMEOUT_MS
    while (this.openDocuments() > 0 && Date.now() < deadline) {
      this.hocuspocus.flushPendingStores()
      await sleep(20)
    }
    const grace = Date.now() + SHUTDOWN_SOCKET_GRACE_MS
    while (this.connections.allSockets().length > 0 && Date.now() < grace) {
      await sleep(20)
    }
    for (const socket of this.connections.allSockets()) {
      socket.ws.terminate()
    }
    this.versions.stop()
  }

  private openDocuments(): number {
    return this.hocuspocus.documents.size + this.hocuspocus.loadingDocuments.size
  }
}
