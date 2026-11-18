// -- Imports bibliothèques --
import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'

// -- Imports internes --
import { MAX_ATTEMPTS, isRetryableStatus, retryDelayMs } from './delivery-policy.js'
import { DeliverySender } from './delivery-sender.js'
import { DeliveryRepo } from './delivery.repo.js'
import type { AttemptOutcome } from './delivery.repo.js'
import { isDestinationAllowed } from './destination-pattern.js'
import { DestinationRepo } from './destination.repo.js'
import { WebhookContextRepo } from './webhook-context.repo.js'
import { bodyOf, isPageEvent } from './webhook-payload.js'
import type { StoredPayload } from './webhook-payload.js'
import { WebhookSettings } from './webhook-settings.js'
import { WebhookRepo } from './webhook.repo.js'
import type { ClaimedDelivery, WebhookRecord } from './webhook.types.js'
import { AuditService } from '../audit/audit.service.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { OutboundError } from '../outbound/outbound-request.js'

const POLL_MS = 2_000
/** Une livraison prise depuis plus longtemps que cela est reprise : son worker s'est arrêté en route. */
const STALE_AFTER_MS = 10 * 60_000
const KEEP_MS = 14 * 24 * 60 * 60_000
const PRUNE_EVERY_MS = 60 * 60_000

const settled = (
  outcome: Partial<AttemptOutcome> & Pick<AttemptOutcome, 'state'>,
): AttemptOutcome => ({
  error: null,
  responseStatus: null,
  durationMs: null,
  ...outcome,
})

/**
 * Le worker des livraisons : une boucle dans le processus de l'API qui prend les livraisons une par une, les envoie
 * signées, et réessaie avec un délai croissant jusqu'à un maximum avant de les abandonner. Elle démarre avec
 * l'application et s'arrête proprement à l'arrêt ; en test elle ne démarre pas, les tests appellent `runOnce` ou `drain`.
 */
@Injectable()
export class DeliveryWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DeliveryWorker.name)
  private timer: NodeJS.Timeout | null = null
  private running: Promise<void> | null = null
  private stopped = false
  private lastPrune = 0

  constructor(
    private readonly deliveries: DeliveryRepo,
    private readonly webhooks: WebhookRepo,
    private readonly destinations: DestinationRepo,
    private readonly context: WebhookContextRepo,
    private readonly sender: DeliverySender,
    private readonly secrets: SecretBoxService,
    private readonly audit: AuditService,
    private readonly settings: WebhookSettings,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.NODE_ENV !== 'test') {
      this.schedule(0)
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    await this.running
  }

  /** Traite au plus une livraison prête ; faux quand il n'y en avait aucune. */
  async runOnce(now: Date = new Date()): Promise<boolean> {
    const delivery = await this.deliveries.claim(now)
    if (delivery === null) {
      return false
    }
    let outcome: AttemptOutcome
    try {
      outcome = await this.attempt(delivery, now)
    } catch {
      this.logger.warn(`Delivery ${delivery.id} failed unexpectedly`)
      outcome = this.failure(delivery, now, 'internal', true)
    }
    await this.settle(delivery, outcome, now)

    return true
  }

  /** Traite les livraisons prêtes jusqu'à épuisement (ou `max`) ; rend leur nombre. */
  async drain(max = 1_000, now: Date = new Date()): Promise<number> {
    let count = 0
    while (count < max && (await this.runOnce(now))) {
      count += 1
    }

    return count
  }

  /** Une tentative : les contrôles du moment, puis l'envoi. */
  private async attempt(delivery: ClaimedDelivery, now: Date): Promise<AttemptOutcome> {
    const webhook = await this.webhooks.findById(delivery.webhookId)
    if (webhook === null || !webhook.enabled) {
      return settled({ state: 'skipped', error: 'webhook_disabled' })
    }
    if (isPageEvent(delivery.event) && (await this.pageHidden(delivery))) {
      return settled({ state: 'skipped', error: 'page_restricted' })
    }
    if (!isDestinationAllowed(new URL(webhook.url), await this.destinations.hosts())) {
      return settled({ state: 'dead', error: 'destination_not_allowed' })
    }

    return this.send(delivery, webhook, now)
  }

  /** Une page restreinte (ou disparue) entre l'émission et l'envoi n'est jamais envoyée. */
  private async pageHidden(delivery: ClaimedDelivery): Promise<boolean> {
    const pageId = delivery.subjectId
    const page = pageId === null ? null : await this.context.page(pageId)

    return page === null || page.restricted
  }

  private async send(
    delivery: ClaimedDelivery,
    webhook: WebhookRecord,
    now: Date,
  ): Promise<AttemptOutcome> {
    try {
      const response = await this.sender.send({
        id: delivery.id,
        event: delivery.event,
        url: webhook.url,
        secret: this.secrets.open(webhook.secretSealed),
        body: bodyOf(delivery.id, delivery.payload as StoredPayload),
      })
      const base = { responseStatus: response.status, durationMs: response.durationMs }
      if (response.status >= 200 && response.status < 300) {
        return settled({ state: 'done', ...base })
      }
      if (isRetryableStatus(response.status)) {
        return this.failure(
          delivery,
          now,
          `http_${response.status}`,
          false,
          response.retryAfter,
          base,
        )
      }

      return settled({
        state: 'dead',
        error:
          response.status >= 300 && response.status < 400 ? 'redirect' : `http_${response.status}`,
        ...base,
      })
    } catch (error) {
      if (error instanceof OutboundError && error.code === 'address_refused') {
        return settled({ state: 'dead', error: 'address_refused' })
      }

      return this.failure(
        delivery,
        now,
        error instanceof OutboundError ? error.code : 'internal',
        false,
      )
    }
  }

  /** Un échec qui se réessaie : en attente avec un délai, ou abandonné au maximum d'essais (ou quand `final`). */
  private failure(
    delivery: ClaimedDelivery,
    now: Date,
    error: string,
    final: boolean,
    retryAfter: string | null = null,
    extra: Pick<AttemptOutcome, 'responseStatus' | 'durationMs'> = {
      responseStatus: null,
      durationMs: null,
    },
  ): AttemptOutcome {
    if (final || delivery.attempts >= MAX_ATTEMPTS) {
      return { state: 'dead', error, ...extra }
    }

    return {
      state: 'pending',
      error,
      ...extra,
      retryAt: new Date(now.getTime() + retryDelayMs(delivery.attempts, retryAfter, now)),
    }
  }

  /** Écrit le résultat, puis tient la série d'échecs du webhook : une série trop longue le désactive, avec une trace. */
  private async settle(
    delivery: ClaimedDelivery,
    outcome: AttemptOutcome,
    now: Date,
  ): Promise<void> {
    await this.deliveries.settle(delivery.id, outcome, now)
    if (outcome.state === 'done') {
      await this.webhooks.recordSuccess(delivery.webhookId)
    } else if (outcome.state === 'dead') {
      const projectId = await this.webhooks.recordDead(
        delivery.webhookId,
        this.settings.disableAfter,
        now,
      )
      if (projectId !== null) {
        await this.audit.record({
          actorId: null,
          action: 'webhook.disabled_auto',
          targetType: 'webhook',
          targetId: delivery.webhookId,
          data: { projectId, reason: 'consecutive_failures', limit: this.settings.disableAfter },
        })
      }
    }
  }

  /** Reprend les livraisons abandonnées en route et, au plus une fois par heure (ou si `force`), supprime les anciennes. */
  async maintain(now: Date = new Date(), force = false): Promise<void> {
    await this.deliveries.releaseStale(new Date(now.getTime() - STALE_AFTER_MS))
    if (force || now.getTime() - this.lastPrune > PRUNE_EVERY_MS) {
      this.lastPrune = now.getTime()
      await this.deliveries.prune(new Date(now.getTime() - KEEP_MS))
    }
  }

  private schedule(delay: number): void {
    if (this.stopped) {
      return
    }
    this.timer = setTimeout(() => {
      this.timer = null
      this.running = this.tick().finally(() => {
        this.running = null
        this.schedule(POLL_MS)
      })
    }, delay)
  }

  private async tick(): Promise<void> {
    try {
      const now = new Date()
      await this.maintain(now)
      await this.drain(100, now)
    } catch {
      this.logger.warn('Webhook worker tick failed')
    }
  }
}
