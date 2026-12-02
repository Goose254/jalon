// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { ConnectionRepo, readLimits } from './connection.repo.js'
import type { ConnectionView, RevokeReason } from './oauth.types.js'
import { AuditService } from '../audit/audit.service.js'

/** Qui révoque : la personne, un administrateur, ou le système (rejeu détecté, révocation par le client). */
export type Revoker = { actorId: string | null; reason: RevokeReason; ip?: string | null }

/**
 * Les connexions d'assistants d'une personne : la liste qu'elle voit et que voit un administrateur, et la révocation,
 * effective à la requête suivante (l'authentification relit la connexion à chaque appel). Chaque révocation est
 * journalisée avec son auteur et son motif.
 */
@Injectable()
export class ConnectionService {
  constructor(
    private readonly connections: ConnectionRepo,
    private readonly audit: AuditService,
  ) {}

  /** Connexions actives de la personne, avec les projets et espaces de leurs limites nommés. */
  async list(userId: string, now: Date = new Date()): Promise<ConnectionView[]> {
    const rows = await this.connections.listLive(userId, now)
    const limits = rows.map((row) => readLimits(row.limits) ?? null)
    const names = await this.connections.namesOf(
      limits.flatMap((limit) => limit?.projects ?? []),
      limits.flatMap((limit) => limit?.spaces ?? []),
    )
    const named = (id: string) => ({
      id,
      key: names.get(id)?.key ?? null,
      name: names.get(id)?.name ?? null,
    })

    return rows.map((row, index) => {
      const limit = limits[index] ?? null

      return {
        id: row.id,
        clientName: row.client.name,
        access: row.access,
        limits:
          limit === null
            ? null
            : { projects: limit.projects.map(named), spaces: limit.spaces.map(named) },
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        lastUsedAt: row.lastUsedAt,
        lastUsedIp: row.lastUsedIp,
      }
    })
  }

  /** Révoque une connexion de la personne ; 404 pour une connexion inconnue, révoquée ou d'un autre compte. */
  async revokeOf(userId: string, connectionId: string, by: Revoker): Promise<void> {
    const found = await this.connections.findLiveOf(userId, connectionId, new Date())
    if (found === null || !(await this.connections.revoke(found.id, by.reason, by.actorId))) {
      throw new NotFoundException()
    }
    await this.record(userId, found.id, found.client.name, by)
  }

  /** Révoque toutes les connexions actives de la personne ; rend leur nombre. */
  async revokeAll(userId: string, by: Revoker): Promise<number> {
    const revoked = await this.connections.revokeAllOf(userId, by.reason, by.actorId)
    for (const connection of revoked) {
      await this.record(userId, connection.id, connection.clientName, by)
    }

    return revoked.length
  }

  /** Révoque une connexion désignée par le système (rejeu, révocation demandée par son client). */
  async revokeById(connectionId: string, by: Revoker): Promise<void> {
    const owner = await this.connections.ownerOf(connectionId)
    if (owner !== null && (await this.connections.revoke(connectionId, by.reason, by.actorId))) {
      await this.record(owner.userId, connectionId, owner.clientName, by)
    }
  }

  private record(
    userId: string,
    connectionId: string,
    clientName: string | null,
    by: Revoker,
  ): Promise<void> {
    return this.audit.record({
      actorId: by.actorId,
      action: 'oauth.connection.revoke',
      targetType: 'user',
      targetId: userId,
      data: { connectionId, client: clientName, reason: by.reason },
      ip: by.ip ?? null,
    })
  }
}
