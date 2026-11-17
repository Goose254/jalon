// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ClaimedEvent, DeadEventView, EventPayload } from './event.types.js'
import { Prisma } from '../../database/generated/client.js'
import { PrismaService } from '../../database/prisma.service.js'

/**
 * La file des événements reçus. Un événement n'est pris que si aucun événement plus ancien du même lien n'attend ou n'est
 * en cours : l'ordre par lien est celui de la réception. La prise verrouille la ligne et saute celles que d'autres
 * workers tiennent.
 */
@Injectable()
export class EventRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Range l'événement ; faux quand cette livraison est déjà connue (doublon ignoré). */
  async insert(input: {
    linkId: string
    deliveryId: string
    kind: string
    payload: EventPayload
  }): Promise<boolean> {
    const result = await this.prisma.gitlabEvent.createMany({
      data: [{ ...input, payload: input.payload as Prisma.InputJsonObject }],
      skipDuplicates: true,
    })

    return result.count > 0
  }

  /** Prend le plus ancien événement prêt, ou `null` quand il n'y en a pas. */
  async claim(now: Date): Promise<ClaimedEvent | null> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT e.id
        FROM gitlab_event e
        WHERE e.state = 'pending'
          AND e.next_attempt_at <= ${now}
          AND NOT EXISTS (
            SELECT 1 FROM gitlab_event earlier
            WHERE earlier.link_id = e.link_id
              AND earlier.state IN ('pending', 'processing')
              AND (earlier.received_at, earlier.id) < (e.received_at, e.id)
          )
        ORDER BY e.received_at, e.id
        LIMIT 1
        FOR UPDATE OF e SKIP LOCKED
      `)
      const id = rows[0]?.id
      if (id === undefined) {
        return null
      }
      const row = await tx.gitlabEvent.update({
        where: { id },
        data: { state: 'processing', claimedAt: now, attempts: { increment: 1 } },
      })

      return {
        id: row.id,
        linkId: row.linkId,
        kind: row.kind,
        payload: row.payload,
        receivedAt: row.receivedAt,
        attempts: row.attempts,
      }
    })
  }

  async markDone(id: string, now: Date): Promise<void> {
    await this.prisma.gitlabEvent.update({
      where: { id },
      data: { state: 'done', processedAt: now, lastError: null, claimedAt: null },
    })
  }

  /** Remet l'événement en attente à `retryAt`, ou l'abandonne quand `retryAt` est nul. */
  async markFailed(id: string, error: string, retryAt: Date | null): Promise<void> {
    await this.prisma.gitlabEvent.update({
      where: { id },
      data:
        retryAt === null
          ? { state: 'dead', lastError: error, claimedAt: null }
          : { state: 'pending', lastError: error, nextAttemptAt: retryAt, claimedAt: null },
    })
  }

  /** Remet en attente les événements pris depuis trop longtemps (un worker arrêté en route). */
  async releaseStale(before: Date): Promise<number> {
    const result = await this.prisma.gitlabEvent.updateMany({
      where: { state: 'processing', claimedAt: { lt: before } },
      data: { state: 'pending', claimedAt: null },
    })

    return result.count
  }

  /** Supprime les événements traités avant `before`. */
  async pruneDone(before: Date): Promise<number> {
    const result = await this.prisma.gitlabEvent.deleteMany({
      where: { state: 'done', processedAt: { lt: before } },
    })

    return result.count
  }

  /** Les événements abandonnés des liens du projet, du plus récent au plus ancien. */
  async listDead(projectId: string, limit: number): Promise<DeadEventView[]> {
    const rows = await this.prisma.gitlabEvent.findMany({
      where: { state: 'dead', link: { projectId } },
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        linkId: true,
        kind: true,
        receivedAt: true,
        attempts: true,
        lastError: true,
        link: { select: { path: true } },
      },
    })

    return rows.map((row) => ({
      id: row.id,
      linkId: row.linkId,
      repository: row.link.path,
      kind: row.kind,
      receivedAt: row.receivedAt,
      attempts: row.attempts,
      error: row.lastError,
    }))
  }

  /** Remet un événement abandonné du projet en attente ; faux quand il n'y en a pas de tel. */
  async replay(projectId: string, id: string, now: Date): Promise<boolean> {
    const result = await this.prisma.gitlabEvent.updateMany({
      where: { id, state: 'dead', link: { projectId } },
      data: { state: 'pending', attempts: 0, nextAttemptAt: now, lastError: null, claimedAt: null },
    })

    return result.count > 0
  }

  /** Vrai quand l'événement existe dans le projet, quel que soit son état. */
  async existsInProject(projectId: string, id: string): Promise<boolean> {
    return (await this.prisma.gitlabEvent.count({ where: { id, link: { projectId } } })) > 0
  }
}
