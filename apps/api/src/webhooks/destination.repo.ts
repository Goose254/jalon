// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { DestinationView } from './webhook.types.js'
import { PrismaService } from '../database/prisma.service.js'

/** La liste des destinations autorisées de l'instance. */
@Injectable()
export class DestinationRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<DestinationView[]> {
    const rows = await this.prisma.webhookDestination.findMany({ orderBy: { host: 'asc' } })

    return rows.map((row) => ({ id: row.id, host: row.host, createdAt: row.createdAt }))
  }

  async hosts(): Promise<string[]> {
    return (await this.list()).map((row) => row.host)
  }

  /** Ajoute l'hôte ; `null` quand il y est déjà. */
  async add(host: string, createdById: string | null): Promise<DestinationView | null> {
    const existing = await this.prisma.webhookDestination.findUnique({ where: { host } })
    if (existing !== null) {
      return null
    }
    const row = await this.prisma.webhookDestination.create({ data: { host, createdById } })

    return { id: row.id, host: row.host, createdAt: row.createdAt }
  }

  /**
   * Retire l'hôte et désactive, dans la même transaction, les webhooks qui visaient un hôte devenu non autorisé.
   * Rend le nombre de webhooks désactivés, ou `null` quand l'entrée n'existe pas.
   */
  async remove(
    id: string,
    isStillAllowed: (url: string, hosts: readonly string[]) => boolean,
    now: Date,
  ): Promise<{ host: string; disabled: { id: string; projectId: string }[] } | null> {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.webhookDestination.findUnique({ where: { id } })
      if (entry === null) {
        return null
      }
      await tx.webhookDestination.delete({ where: { id } })
      const hosts = (await tx.webhookDestination.findMany({ select: { host: true } })).map(
        (row) => row.host,
      )
      const active = await tx.webhook.findMany({
        where: { enabled: true },
        select: { id: true, projectId: true, url: true },
      })
      const stranded = active.filter((webhook) => !isStillAllowed(webhook.url, hosts))
      if (stranded.length > 0) {
        await tx.webhook.updateMany({
          where: { id: { in: stranded.map((webhook) => webhook.id) } },
          data: { enabled: false, disabledReason: 'destination_removed', disabledAt: now },
        })
      }

      return {
        host: entry.host,
        disabled: stranded.map((webhook) => ({ id: webhook.id, projectId: webhook.projectId })),
      }
    })
  }
}
