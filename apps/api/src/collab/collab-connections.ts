// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { WebSocket } from 'ws'

// -- Imports internes --
import type { LiveConnection, LiveSocket } from './collab.types.js'

/** Longueur maximale du motif d'une fermeture : 123 octets au plus dans une trame de contrôle. */
const REASON_MAX = 100

/**
 * Registre des sockets et des connexions ouvertes. Les hooks de Hocuspocus n'atteignent pas la socket : on la
 * retrouve par la requête d'ouverture. Seul endroit où le serveur ferme une socket de lui-même.
 */
@Injectable()
export class CollabConnections {
  private readonly byRequest = new WeakMap<Request, LiveSocket>()
  private readonly sockets = new Set<LiveSocket>()
  private readonly live = new Map<object, LiveConnection>()

  addSocket(request: Request, socket: LiveSocket): void {
    this.byRequest.set(request, socket)
    this.sockets.add(socket)
  }

  removeSocket(socket: LiveSocket): void {
    this.sockets.delete(socket)
  }

  socketOf(request: Request): LiveSocket | undefined {
    return this.byRequest.get(request)
  }

  socketById(socketId: string): LiveSocket | undefined {
    return [...this.sockets].find((socket) => socket.socketId === socketId)
  }

  /** Pages que ce compte tient ouvertes sur d'autres sockets que `except`, chacune comptée une fois. */
  openPagesOf(userId: string, except: LiveSocket): Set<string> {
    const pages = new Set<string>()
    for (const socket of this.sockets) {
      if (socket !== except && socket.userId === userId && socket.pageId !== null) {
        pages.add(socket.pageId)
      }
    }

    return pages
  }

  allSockets(): LiveSocket[] {
    return [...this.sockets]
  }

  add(connection: LiveConnection): void {
    this.live.set(connection.connection, connection)
  }

  remove(connection: LiveConnection['connection']): void {
    this.live.delete(connection)
  }

  get(connection: LiveConnection['connection']): LiveConnection | undefined {
    return this.live.get(connection)
  }

  all(): LiveConnection[] {
    return [...this.live.values()]
  }

  /** Ferme la socket avec ce code ; sans effet quand elle est déjà fermée ou en cours de fermeture. */
  closeSocket(socket: LiveSocket, code: number, reason: string): void {
    if (socket.ws.readyState === WebSocket.OPEN) {
      socket.ws.close(code, reason.slice(0, REASON_MAX))
    }
  }

  /**
   * Ferme la connexion : plus aucun message n'est appliqué, la socket est fermée avec ce code et la connexion
   * quitte le document, ce qui peut le décharger.
   */
  close(live: LiveConnection, code: number, reason: string): void {
    live.closing = true
    live.connection.readOnly = true
    this.closeSocket(live.socket, code, reason)
    live.connection.close({ code, reason })
  }
}
