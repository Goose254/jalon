// -- Imports bibliothèques --
import type { WebhookDisabledReason, WebhookEvent } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { WebhookRecord } from './webhook.types.js'
import type { Webhook } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'

const toRecord = (row: Webhook): WebhookRecord => ({
  id: row.id,
  projectId: row.projectId,
  name: row.name,
  url: row.url,
  events: row.events as WebhookEvent[],
  enabled: row.enabled,
  disabledReason: row.disabledReason as WebhookDisabledReason | null,
  disabledAt: row.disabledAt,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  secretSealed: row.secretSealed,
  consecutiveFailures: row.consecutiveFailures,
})

export type WebhookPatch = {
  name?: string
  url?: string
  events?: WebhookEvent[]
  enabled?: boolean
  secretSealed?: string
}

/** Les webhooks des projets. Toute lecture ou écriture par identifiant est bornée au projet. */
@Injectable()
export class WebhookRepo {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string): Promise<WebhookRecord[]> {
    const rows = await this.prisma.webhook.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

    return rows.map(toRecord)
  }

  async find(projectId: string, id: string): Promise<WebhookRecord | null> {
    const row = await this.prisma.webhook.findFirst({ where: { id, projectId } })

    return row === null ? null : toRecord(row)
  }

  /** Le webhook sans connaître son projet : pour le worker, qui n'a pas d'appelant. */
  async findById(id: string): Promise<WebhookRecord | null> {
    const row = await this.prisma.webhook.findUnique({ where: { id } })

    return row === null ? null : toRecord(row)
  }

  async count(projectId: string): Promise<number> {
    return this.prisma.webhook.count({ where: { projectId } })
  }

  async create(input: {
    projectId: string
    name: string
    url: string
    events: WebhookEvent[]
    enabled: boolean
    secretSealed: string
    createdById: string
  }): Promise<WebhookRecord> {
    return toRecord(await this.prisma.webhook.create({ data: input }))
  }

  /**
   * Applique le changement. Activer un webhook efface son motif de désactivation et sa série d'échecs ; en désactiver
   * un le laisse sans motif (c'est un choix de l'administrateur).
   */
  async update(projectId: string, id: string, patch: WebhookPatch): Promise<WebhookRecord | null> {
    const current = await this.find(projectId, id)
    if (current === null) {
      return null
    }
    const switching = patch.enabled !== undefined && patch.enabled !== current.enabled
    const row = await this.prisma.webhook.update({
      where: { id },
      data: {
        ...patch,
        ...(patch.enabled === true && switching
          ? { disabledReason: null, disabledAt: null, consecutiveFailures: 0 }
          : {}),
        ...(patch.enabled === false && switching ? { disabledAt: new Date() } : {}),
      },
    })

    return toRecord(row)
  }

  async remove(projectId: string, id: string): Promise<boolean> {
    return (await this.prisma.webhook.deleteMany({ where: { id, projectId } })).count > 0
  }

  /** Les webhooks actifs du projet qui demandent cet événement. */
  async enabledFor(projectId: string, event: WebhookEvent): Promise<WebhookRecord[]> {
    const rows = await this.prisma.webhook.findMany({
      where: { projectId, enabled: true, events: { has: event } },
      orderBy: { id: 'asc' },
    })

    return rows.map(toRecord)
  }

  /** Un envoi réussi remet la série d'échecs à zéro. */
  async recordSuccess(id: string): Promise<void> {
    await this.prisma.webhook.updateMany({
      where: { id, consecutiveFailures: { gt: 0 } },
      data: { consecutiveFailures: 0 },
    })
  }

  /**
   * Compte une livraison abandonnée de plus et désactive le webhook quand la série atteint `limit`. Rend l'identifiant
   * du projet quand la désactivation vient d'avoir lieu, sinon `null`.
   */
  async recordDead(id: string, limit: number, now: Date): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const counted = await tx.webhook.updateMany({
        where: { id },
        data: { consecutiveFailures: { increment: 1 } },
      })
      const row = counted.count === 0 ? null : await tx.webhook.findUnique({ where: { id } })
      if (row === null || !row.enabled || row.consecutiveFailures < limit) {
        return null
      }
      await tx.webhook.update({
        where: { id },
        data: { enabled: false, disabledReason: 'consecutive_failures', disabledAt: now },
      })

      return row.projectId
    })
  }
}
