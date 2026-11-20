// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

/** Suppressions par lots : chacune tient dans une transaction et ne dépasse jamais `limit` lignes. */
@Injectable()
export class MaintenancePurgeRepo {
  constructor(private readonly prisma: PrismaService) {}

  /** Supprime les notifications lues avant `cutoff`. */
  deleteReadNotifications(cutoff: Date, limit: number): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.notification.findMany({
        where: { readAt: { lt: cutoff } },
        select: { id: true },
        take: limit,
      })
      const result = await tx.notification.deleteMany({
        where: { id: { in: rows.map((row) => row.id) } },
      })

      return result.count
    })
  }

  /** Supprime les lignes d'idempotence réservées avant `cutoff`. */
  deleteIdempotency(cutoff: Date, limit: number): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.apiIdempotency.findMany({
        where: { createdAt: { lt: cutoff } },
        select: { id: true },
        take: limit,
      })
      const result = await tx.apiIdempotency.deleteMany({
        where: { id: { in: rows.map((row) => row.id) } },
      })

      return result.count
    })
  }

  /**
   * Supprime des pages archivées avant `cutoff` qui n'ont plus de sous-page, feuilles d'abord : un parent devient une
   * feuille au lot suivant. Rend le nombre de pages et les clés des fichiers de leurs pièces jointes.
   */
  deleteArchivedPages(
    cutoff: Date,
    limit: number,
  ): Promise<{ count: number; storageKeys: string[] }> {
    return this.prisma.$transaction(async (tx) => {
      const pages = await tx.page.findMany({
        where: { archivedAt: { lt: cutoff }, children: { none: {} } },
        select: { id: true },
        take: limit,
      })
      const ids = pages.map((page) => page.id)
      const files = await tx.pageAttachment.findMany({
        where: { pageId: { in: ids } },
        select: { storageKey: true },
      })
      const result = await tx.page.deleteMany({ where: { id: { in: ids } } })

      return { count: result.count, storageKeys: files.map((file) => file.storageKey) }
    })
  }
}
