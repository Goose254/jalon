// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { AuditEntry, AuditQuery, AuditRow, JsonValue } from './audit.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** Le journal est en ajout seul : ce dépôt n'expose que l'insertion et la lecture. */
@Injectable()
export class AuditRepo {
  constructor(private readonly prisma: PrismaService) {}

  async insert(entry: AuditEntry): Promise<void> {
    await this.prisma.auditEvent.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        data: entry.data ?? undefined,
        ip: entry.ip ?? null,
      },
    })
  }

  /** Événements du plus récent au plus ancien (date puis identifiant), à partir du curseur ; `limit` lignes au plus. */
  async list(query: AuditQuery): Promise<AuditRow[]> {
    const { category, from, to, after } = query
    const rows = await this.prisma.auditEvent.findMany({
      where: {
        AND: [
          category === undefined ? {} : { action: { startsWith: `${category}.` } },
          from === undefined ? {} : { createdAt: { gte: from } },
          to === undefined ? {} : { createdAt: { lt: to } },
          after === undefined
            ? {}
            : {
                OR: [
                  { createdAt: { lt: after.createdAt } },
                  { createdAt: after.createdAt, id: { lt: after.id } },
                ],
              },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit,
    })

    return rows.map((row) => ({ ...row, data: row.data as JsonValue | null }))
  }
}
