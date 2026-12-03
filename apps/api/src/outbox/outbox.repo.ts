// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { decodeEvent } from './outbox-codec.js'
import type { ClaimedOutboxRow } from './outbox.types.js'
import { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

/**
 * La lecture de l'outbox par le répartiteur. Une ligne n'est prise que si aucune ligne plus ancienne du même projet n'est
 * encore à remettre : l'ordre par projet est celui de `seq`. La prise verrouille la ligne et saute celles que d'autres
 * répartiteurs tiennent ; une prise plus vieille que `leaseMs` est reprise (le processus qui la tenait s'est arrêté).
 */
@Injectable()
export class OutboxRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Prend la plus ancienne ligne prête, ou `null` quand il n'y en a pas. */
  async claim(now: Date, leaseMs: number): Promise<ClaimedOutboxRow | null> {
    const leaseEnd = new Date(now.getTime() - leaseMs)

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT d.id
        FROM domain_event_outbox d
        WHERE d.processed_at IS NULL
          AND d.parked_at IS NULL
          AND d.next_attempt_at <= ${now}
          AND (d.claimed_at IS NULL OR d.claimed_at < ${leaseEnd})
          AND NOT EXISTS (
            SELECT 1 FROM domain_event_outbox earlier
            WHERE earlier.processed_at IS NULL
              AND earlier.parked_at IS NULL
              AND earlier.project_id IS NOT DISTINCT FROM d.project_id
              AND earlier.seq < d.seq
          )
        ORDER BY d.seq
        LIMIT 1
        FOR UPDATE OF d SKIP LOCKED
      `)
      const id = rows[0]?.id
      if (id === undefined) {
        return null
      }
      const row = await tx.domainEventOutbox.update({
        where: { id },
        data: { claimedAt: now, attempts: { increment: 1 } },
      })

      return {
        id: row.id,
        seq: Number(row.seq),
        createdAt: row.createdAt,
        attempts: row.attempts,
        event: decodeEvent(row),
      }
    })
  }

  async markProcessed(id: string, now: Date): Promise<void> {
    await this.prisma.domainEventOutbox.update({
      where: { id },
      data: { processedAt: now, claimedAt: null, lastError: null },
    })
  }

  /** Note l'échec : la ligne repart à `retryAt`, ou est mise de côté quand `retryAt` est nul. */
  async markFailed(id: string, code: string, retryAt: Date | null, now: Date): Promise<void> {
    await this.prisma.domainEventOutbox.update({
      where: { id },
      data: {
        lastError: code,
        claimedAt: null,
        ...(retryAt === null ? { parkedAt: now } : { nextAttemptAt: retryAt }),
      },
    })
  }

  /** Les lignes mises de côté : un nombre, jamais le contenu. */
  parkedCount(): Promise<number> {
    return this.prisma.domainEventOutbox.count({
      where: { parkedAt: { not: null }, processedAt: null },
    })
  }
}
