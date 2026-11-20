// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { PrismaService } from '../database/prisma.service.js'

export type QueueBacklog = { dead: number; stuck: number }

/** Compte les éléments des deux files, sans rien en lire. */
@Injectable()
export class MonitoringRepo {
  constructor(private readonly prisma: PrismaService) {}

  async queueBacklog(pendingBefore: Date, processingBefore: Date): Promise<QueueBacklog> {
    const [deadEvents, deadDeliveries, stuckEvents, stuckDeliveries] = await Promise.all([
      this.prisma.gitlabEvent.count({ where: { state: 'dead' } }),
      this.prisma.webhookDelivery.count({ where: { state: 'dead' } }),
      this.prisma.gitlabEvent.count({
        where: {
          OR: [
            { state: 'pending', nextAttemptAt: { lt: pendingBefore } },
            { state: 'processing', claimedAt: { lt: processingBefore } },
          ],
        },
      }),
      this.prisma.webhookDelivery.count({
        where: {
          OR: [
            { state: 'pending', nextAttemptAt: { lt: pendingBefore } },
            { state: 'processing', claimedAt: { lt: processingBefore } },
          ],
        },
      }),
    ])

    return { dead: deadEvents + deadDeliveries, stuck: stuckEvents + stuckDeliveries }
  }
}
