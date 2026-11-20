// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { MaintenancePurgeRepo } from './maintenance-purge.repo.js'
import type { MaintenanceJob } from './maintenance.types.js'
import { IDEMPOTENCY_TTL_MS } from '../api-v1/core/idempotency.service.js'
import { AttachmentStorage } from '../attachments/attachment-storage.js'
import { READ_RETENTION_DAYS } from '../notifications/notification.service.js'
import { ARCHIVE_RETENTION_DAYS } from '../pages/page-archive.service.js'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
/** Lignes supprimées par transaction. */
const BATCH_SIZE = 500
/** Lots par passage : un passage reste borné, le suivant reprend là où celui-ci s'arrête. */
const MAX_BATCHES = 20

/** Appelle `batch` jusqu'à ce qu'il ne supprime plus rien, dans la limite de `MAX_BATCHES` ; rend le total. */
const drain = async (batch: () => Promise<number>): Promise<number> => {
  let total = 0
  for (let round = 0; round < MAX_BATCHES; round += 1) {
    const count = await batch()
    if (count === 0) {
      break
    }
    total += count
  }

  return total
}

/**
 * Les tâches de maintenance. Les files de livraisons de webhooks et d'événements GitLab se purgent dans leurs propres
 * workers ; le drapeau des pages orphelines se recalcule à chaque changement d'accès ; le journal d'audit n'est
 * jamais purgé.
 */
@Injectable()
export class MaintenanceTasks {
  readonly jobs: readonly MaintenanceJob[]

  constructor(
    private readonly purge: MaintenancePurgeRepo,
    private readonly storage: AttachmentStorage,
  ) {
    this.jobs = [
      {
        name: 'pages.purge-archived',
        everyMs: DAY_MS,
        run: (now) => this.purgeArchivedPages(now),
      },
      {
        name: 'notifications.prune-read',
        everyMs: DAY_MS,
        run: (now) =>
          drain(() =>
            this.purge.deleteReadNotifications(
              new Date(now.getTime() - READ_RETENTION_DAYS * DAY_MS),
              BATCH_SIZE,
            ),
          ),
      },
      {
        name: 'api.prune-idempotency',
        everyMs: HOUR_MS,
        run: (now) =>
          drain(() =>
            this.purge.deleteIdempotency(new Date(now.getTime() - IDEMPOTENCY_TTL_MS), BATCH_SIZE),
          ),
      },
    ]
  }

  private async purgeArchivedPages(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - ARCHIVE_RETENTION_DAYS * DAY_MS)

    return drain(async () => {
      const { count, storageKeys } = await this.purge.deleteArchivedPages(cutoff, BATCH_SIZE)
      for (const key of storageKeys) {
        await this.storage.remove(key)
      }

      return count
    })
  }
}
