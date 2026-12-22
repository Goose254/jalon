// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { MaintenancePurgeRepo } from './maintenance-purge.repo.js'
import type { MaintenanceJob } from './maintenance.types.js'
import { IDEMPOTENCY_TTL_MS } from '../api-v1/core/idempotency.service.js'
import { AttachmentStorage } from '../attachments/attachment-storage.js'
import { AutomationSchedule } from '../automation/automation-schedule.service.js'
import { InboundMailService } from '../inbound-mail/inbound-mail.service.js'
import { IssueAutoArchiveService } from '../issues/issue-auto-archive.service.js'
import { NotificationDigestService } from '../notifications/notification-digest.service.js'
import { READ_RETENTION_DAYS } from '../notifications/notification.service.js'
import { IDLE_CLIENT_TTL_MS, UNUSED_CLIENT_TTL_MS } from '../oauth/oauth.constants.js'
import { ARCHIVE_RETENTION_DAYS } from '../pages/page-archive.service.js'
import { RecurrenceRunner } from '../recurrences/recurrence-runner.service.js'

const MINUTE_MS = 60 * 1000
/** À chaque tour du planificateur : juste sous la minute, pour qu'un tour sur deux ne tombe pas avant l'échéance. */
const EVERY_TURN_MS = MINUTE_MS - 10_000
const HOUR_MS = 60 * MINUTE_MS
const HALF_HOUR_MS = HOUR_MS / 2
const DAY_MS = 24 * HOUR_MS
/** Les lignes remises de l'outbox des changements se gardent ce temps, pour qu'on puisse encore les consulter. */
const OUTBOX_RETENTION_DAYS = 3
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
    private readonly digests: NotificationDigestService,
    private readonly autoArchive: IssueAutoArchiveService,
    private readonly automation: AutomationSchedule,
    private readonly inboundMail: InboundMailService,
    private readonly recurrences: RecurrenceRunner,
  ) {
    this.jobs = [
      {
        name: 'issues.auto-archive',
        everyMs: DAY_MS,
        run: (now) => this.autoArchive.run(now),
      },
      {
        name: 'automation.scheduled',
        everyMs: HOUR_MS,
        run: (now) => this.automation.run(now),
      },
      {
        name: 'automation.prune-runs',
        everyMs: DAY_MS,
        run: (now) => this.automation.prune(now),
      },
      {
        name: 'recurrence.run',
        everyMs: EVERY_TURN_MS,
        run: (now) => this.recurrences.run(now),
      },
      {
        name: 'recurrence.prune-runs',
        everyMs: DAY_MS,
        run: () => drain(() => this.recurrences.prune(BATCH_SIZE)),
      },
      {
        // La relève suit elle-même l'intervalle réglé dans l'administration.
        name: 'mail.inbound',
        everyMs: EVERY_TURN_MS,
        run: (now) => this.inboundMail.run(now),
      },
      {
        name: 'mail.inbound-prune',
        everyMs: DAY_MS,
        run: (now) => drain(() => this.inboundMail.prune(now, BATCH_SIZE)),
      },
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
        // Plus d'un passage par heure : un passage manqué pendant l'heure du résumé le ferait sauter un jour.
        name: 'notifications.send-digests',
        everyMs: HALF_HOUR_MS,
        run: (now) => this.digests.sendDue(now),
      },
      {
        name: 'outbox.prune-processed',
        everyMs: HOUR_MS,
        run: (now) =>
          drain(() =>
            this.purge.deleteProcessedOutbox(
              new Date(now.getTime() - OUTBOX_RETENTION_DAYS * DAY_MS),
              BATCH_SIZE,
            ),
          ),
      },
      {
        name: 'account.purge-email-changes',
        everyMs: HOUR_MS,
        run: (now) => drain(() => this.purge.deleteExpiredEmailChanges(now, BATCH_SIZE)),
      },
      {
        name: 'api.prune-idempotency',
        everyMs: HOUR_MS,
        run: (now) =>
          drain(() =>
            this.purge.deleteIdempotency(new Date(now.getTime() - IDEMPOTENCY_TTL_MS), BATCH_SIZE),
          ),
      },
      {
        name: 'oauth.purge',
        everyMs: HOUR_MS,
        run: (now) => this.purgeOAuth(now),
      },
    ]
  }

  /**
   * Connexions d'assistants : jetons d'accès échus, connexions révoquées ou échues, lignes d'idempotence anciennes, puis
   * clients sans connexion jamais servis ou délaissés. Les demandes d'autorisation et les codes vivent dans Valkey et
   * s'y effacent seuls.
   */
  private async purgeOAuth(now: Date): Promise<number> {
    const tokens = await drain(() => this.purge.deleteExpiredAccessTokens(now, BATCH_SIZE))
    const connections = await drain(() => this.purge.deleteDeadConnections(now, BATCH_SIZE))
    const idempotency = await drain(() =>
      this.purge.deleteConnectionIdempotency(
        new Date(now.getTime() - IDEMPOTENCY_TTL_MS),
        BATCH_SIZE,
      ),
    )
    const clients = await drain(() =>
      this.purge.deleteStaleClients(
        new Date(now.getTime() - UNUSED_CLIENT_TTL_MS),
        new Date(now.getTime() - IDLE_CLIENT_TTL_MS),
        BATCH_SIZE,
      ),
    )

    return tokens + connections + idempotency + clients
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
