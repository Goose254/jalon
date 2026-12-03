// -- Imports bibliothèques --
import type { WebhookDeliveryState } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { ClaimedDelivery, DeliveryView } from './webhook.types.js'
import type { JsonValue } from '../audit/audit.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

export type NewDelivery = {
  /** Identifiant imposé : une livraison déjà rangée sous cet identifiant n'est pas rangée une seconde fois. */
  id?: string
  webhookId: string
  event: string
  subjectId: string | null
  payload: { [key: string]: JsonValue }
}

/** Ce que le worker écrit après une tentative. */
export type AttemptOutcome = {
  state: Extract<WebhookDeliveryState, 'done' | 'dead' | 'skipped' | 'pending'>
  error: string | null
  responseStatus: number | null
  durationMs: number | null
  /** Heure du prochain essai quand la livraison repart en attente. */
  retryAt?: Date
}

/**
 * La file des livraisons. Une livraison n'est prise que si aucune livraison plus ancienne du même webhook n'attend
 * ou n'est en cours : l'ordre par webhook est celui de `scheduled_at`. La prise verrouille la ligne et saute celles que
 * d'autres workers tiennent.
 */
@Injectable()
export class DeliveryRepo {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Range une livraison. Avec `coalesceMs`, une livraison du même webhook, du même événement et de la même ressource
   * pas encore partie absorbe la nouvelle (sa charge est remplacée), et une nouvelle n'est programmée que `coalesceMs`
   * après la précédente : au plus une livraison par fenêtre. Rend l'identifiant de la livraison. Les écritures d'un
   * webhook sont sérialisées par un verrou sur sa ligne. Avec `id`, la livraison est rangée au plus une fois.
   */
  async enqueue(input: NewDelivery, now: Date, coalesceMs: number | null): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM webhook WHERE id = ${input.webhookId}::uuid FOR UPDATE`,
      )
      if (
        input.id !== undefined &&
        (await tx.webhookDelivery.findUnique({ where: { id: input.id }, select: { id: true } })) !==
          null
      ) {
        return input.id
      }
      const data = { ...input, payload: input.payload as Prisma.InputJsonObject }
      if (coalesceMs === null || input.subjectId === null) {
        return (
          await tx.webhookDelivery.create({
            data: { ...data, scheduledAt: now, nextAttemptAt: now },
          })
        ).id
      }
      const same = {
        webhookId: input.webhookId,
        event: input.event,
        subjectId: input.subjectId,
      }
      const unsent = await tx.webhookDelivery.findFirst({
        where: { ...same, state: 'pending', attempts: 0 },
        orderBy: { scheduledAt: 'desc' },
      })
      if (unsent !== null) {
        await tx.webhookDelivery.update({
          where: { id: unsent.id },
          data: { payload: data.payload },
        })

        return unsent.id
      }
      const latest = await tx.webhookDelivery.findFirst({
        where: same,
        orderBy: { scheduledAt: 'desc' },
      })
      const scheduledAt = new Date(
        Math.max(now.getTime(), (latest?.scheduledAt.getTime() ?? 0) + coalesceMs),
      )
      const created = await tx.webhookDelivery.create({
        data: { ...data, scheduledAt, nextAttemptAt: scheduledAt },
      })

      return created.id
    })
  }

  /** Prend la plus ancienne livraison prête, ou `null` quand il n'y en a pas. */
  async claim(now: Date): Promise<ClaimedDelivery | null> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT d.id
        FROM webhook_delivery d
        WHERE d.state = 'pending'
          AND d.next_attempt_at <= ${now}
          AND NOT EXISTS (
            SELECT 1 FROM webhook_delivery earlier
            WHERE earlier.webhook_id = d.webhook_id
              AND earlier.state IN ('pending', 'processing')
              AND (earlier.scheduled_at, earlier.id) < (d.scheduled_at, d.id)
          )
        ORDER BY d.scheduled_at, d.id
        LIMIT 1
        FOR UPDATE OF d SKIP LOCKED
      `)
      const id = rows[0]?.id
      if (id === undefined) {
        return null
      }
      const row = await tx.webhookDelivery.update({
        where: { id },
        data: { state: 'processing', claimedAt: now, attempts: { increment: 1 } },
      })

      return {
        id: row.id,
        webhookId: row.webhookId,
        event: row.event,
        subjectId: row.subjectId,
        payload: row.payload,
        attempts: row.attempts,
      }
    })
  }

  async settle(id: string, outcome: AttemptOutcome, now: Date): Promise<void> {
    const retrying = outcome.state === 'pending'
    await this.prisma.webhookDelivery.update({
      where: { id },
      data: {
        state: outcome.state,
        lastError: outcome.error,
        responseStatus: outcome.responseStatus,
        durationMs: outcome.durationMs,
        claimedAt: null,
        ...(retrying ? { nextAttemptAt: outcome.retryAt ?? now } : { finishedAt: now }),
      },
    })
  }

  /** Remet en attente les livraisons prises depuis trop longtemps (un worker arrêté en route). */
  async releaseStale(before: Date): Promise<number> {
    const result = await this.prisma.webhookDelivery.updateMany({
      where: { state: 'processing', claimedAt: { lt: before } },
      data: { state: 'pending', claimedAt: null },
    })

    return result.count
  }

  /** Supprime les livraisons terminées (remises, abandonnées ou écartées) avant `before`. */
  async prune(before: Date): Promise<number> {
    const result = await this.prisma.webhookDelivery.deleteMany({
      where: { state: { in: ['done', 'dead', 'skipped'] }, finishedAt: { lt: before } },
    })

    return result.count
  }

  /** Les livraisons du webhook, des plus récentes aux plus anciennes : jamais la charge. */
  async list(webhookId: string, limit: number): Promise<DeliveryView[]> {
    const rows = await this.prisma.webhookDelivery.findMany({
      where: { webhookId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    })

    return rows.map((row) => ({
      id: row.id,
      webhookId: row.webhookId,
      event: row.event,
      state: row.state,
      attempts: row.attempts,
      responseStatus: row.responseStatus,
      durationMs: row.durationMs,
      error: row.lastError,
      createdAt: row.createdAt,
      nextAttemptAt: row.state === 'pending' ? row.nextAttemptAt : null,
      finishedAt: row.finishedAt,
    }))
  }

  /** Remet une livraison abandonnée du webhook en attente, avec ses essais à zéro ; faux quand il n'y en a pas de telle. */
  async replay(webhookId: string, id: string, now: Date): Promise<boolean> {
    const result = await this.prisma.webhookDelivery.updateMany({
      where: { id, webhookId, state: 'dead' },
      data: {
        state: 'pending',
        attempts: 0,
        nextAttemptAt: now,
        lastError: null,
        responseStatus: null,
        durationMs: null,
        finishedAt: null,
        claimedAt: null,
      },
    })

    return result.count > 0
  }

  async exists(webhookId: string, id: string): Promise<boolean> {
    return (await this.prisma.webhookDelivery.count({ where: { id, webhookId } })) > 0
  }
}
