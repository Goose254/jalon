/*
 * L'entrée de la co-édition : l'écouteur `upgrade` du serveur HTTP de l'API, limité au chemin `/collab`. Le refus se
 * fait avant toute WebSocket, par un statut HTTP : l'origine est celle du site, l'adresse et le compte sont dans
 * leurs limites, le cookie désigne une session vivante et complète d'un compte actif. Un pair non authentifié
 * n'atteint rien d'autre que ce refus.
 */

// -- Imports bibliothèques --
import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'

import { COLLAB_PATH } from '@jalon/shared'
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { HttpAdapterHost } from '@nestjs/core'
import type { Request as ExpressRequest } from 'express'
import { WebSocketServer } from 'ws'

// -- Imports internes --
import { CollabConnections } from './collab-connections.js'
import { CollabRevocationService } from './collab-revocation.service.js'
import { COLLAB_RATE_WINDOW_MS, MESSAGE_OVERHEAD_BYTES } from './collab.constants.js'
import { CollabServer } from './collab.server.js'
import type { LiveSocket } from './collab.types.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { UserService } from '../identity/user.service.js'
import { RateLimitService } from '../rate-limit/rate-limit.service.js'
import { clientAddress } from '../security/client-address.js'
import { readSessionId } from '../session/session-cookie.js'
import { SessionService } from '../session/session.service.js'

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  429: 'Too Many Requests',
  503: 'Service Unavailable',
}

/** Refuse l'ouverture par une réponse HTTP sans corps, puis détruit la socket : aucune WebSocket n'a existé. */
const refuse = (socket: Duplex, status: number): void => {
  if (!socket.destroyed) {
    socket.write(
      `HTTP/1.1 ${status} ${STATUS_TEXT[status] ?? 'Error'}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    )
  }
  socket.destroy()
}

/** Le chemin de la demande, ou `null` quand l'adresse n'est pas lisible. */
const pathOf = (request: IncomingMessage): string | null => {
  try {
    return new URL(request.url ?? '/', 'http://localhost').pathname
  } catch {
    return null
  }
}

@Injectable()
export class CollabGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CollabGateway.name)
  private readonly sockets: WebSocketServer
  private httpServer: Server | null = null
  private stopping = false

  constructor(
    private readonly adapter: HttpAdapterHost,
    @Inject(APP_CONFIG) private readonly config: Env,
    private readonly sessions: SessionService,
    private readonly users: UserService,
    private readonly limits: RateLimitService,
    private readonly connections: CollabConnections,
    private readonly server: CollabServer,
    private readonly revocation: CollabRevocationService,
  ) {
    // La limite du message laisse la place à la mise à jour la plus grosse permise, plus l'en-tête du message.
    this.sockets = new WebSocketServer({
      noServer: true,
      maxPayload: config.COLLAB_MAX_UPDATE_BYTES * 2 + MESSAGE_OVERHEAD_BYTES,
    })
  }

  async onModuleInit(): Promise<void> {
    await this.revocation.start()
    this.httpServer = (this.adapter.httpAdapter?.getHttpServer() as Server | undefined) ?? null
    this.httpServer?.on('upgrade', this.onUpgrade)
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true
    this.httpServer?.off('upgrade', this.onUpgrade)
    await this.server.shutdown()
    this.sockets.close()
  }

  private readonly onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    if (pathOf(request) !== COLLAB_PATH) {
      // Sans autre écouteur, une demande d'ouverture hors de notre chemin n'a personne pour y répondre : on la coupe,
      // comme Node le ferait sans écouteur.
      if ((this.httpServer?.listenerCount('upgrade') ?? 0) <= 1) {
        socket.destroy()
      }

      return
    }
    // Une socket qui se ferme pendant les vérifications ne doit pas lever d'erreur non gérée.
    socket.on('error', () => undefined)
    this.admit(request)
      .then((admitted) => {
        if (typeof admitted === 'number') {
          refuse(socket, admitted)

          return
        }
        this.open(request, socket, head, admitted)
      })
      .catch((error: unknown) => {
        this.logger.error(error instanceof Error ? error.message : 'ouverture impossible')
        refuse(socket, 503)
      })
  }

  /** Les contrôles d'ouverture : le statut du refus, ou l'identité du compte dont la session est vivante. */
  private async admit(
    request: IncomingMessage,
  ): Promise<number | { userId: string; sessionId: string }> {
    if (this.stopping) {
      return 503
    }
    if (request.method !== 'GET' || request.headers.origin !== this.config.APP_ORIGIN) {
      return 403
    }
    const address =
      clientAddress(request as unknown as ExpressRequest, this.config.TRUSTED_PROXY_HOPS) ??
      'inconnue'
    if (
      !(await this.limits.allow(
        'collab-address',
        address,
        this.config.COLLAB_UPGRADES_PER_ADDRESS,
        COLLAB_RATE_WINDOW_MS,
      ))
    ) {
      return 429
    }
    const sessionId = readSessionId(request as unknown as ExpressRequest, this.config)
    const session = sessionId === null ? null : await this.sessions.read(sessionId)
    if (sessionId === null || session === null) {
      return 401
    }
    const user = await this.users.findById(session.userId)
    if (user?.status !== 'active') {
      return 401
    }
    if (
      !(await this.limits.allow(
        'collab-user',
        user.id,
        this.config.COLLAB_UPGRADES_PER_USER,
        COLLAB_RATE_WINDOW_MS,
      ))
    ) {
      return 429
    }

    return { userId: user.id, sessionId }
  }

  private open(
    request: IncomingMessage,
    duplex: Duplex,
    head: Buffer,
    who: { userId: string; sessionId: string },
  ): void {
    if (duplex.destroyed) {
      return
    }
    this.sockets.handleUpgrade(request, duplex, head, (ws) => {
      const socket: LiveSocket = {
        ws,
        socketId: null,
        userId: who.userId,
        sessionId: who.sessionId,
        pageId: null,
        detach: () => undefined,
      }
      const headers = new Headers()
      for (const [name, value] of Object.entries(request.headers)) {
        if (value !== undefined) {
          headers.set(name, Array.isArray(value) ? value.join(', ') : value)
        }
      }
      const hookRequest = new Request(`http://localhost${COLLAB_PATH}`, { headers })
      this.connections.addSocket(hookRequest, socket)
      this.server.attach(ws, hookRequest, socket)
    })
  }
}
