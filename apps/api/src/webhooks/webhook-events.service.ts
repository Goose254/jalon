/*
 * L'écouteur des changements : pour chaque ligne de l'outbox, il cherche les webhooks actifs du projet qui demandent
 * cet événement et range une livraison par webhook. Sans webhook concerné, il n'écrit rien. L'identifiant de chaque
 * livraison se déduit de la ligne et du webhook : remettre la ligne une seconde fois ne range rien de plus.
 */

// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { deliveryIdFor } from './delivery-id.js'
import { DeliveryRepo } from './delivery.repo.js'
import { WebhookContextRepo } from './webhook-context.repo.js'
import { asWebhookEvent, pageSubject, subjectOf, toActor } from './webhook-payload.js'
import type { EventSubject, StoredPayload } from './webhook-payload.js'
import { WebhookRepo } from './webhook.repo.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { OutboxDispatcher } from '../outbox/outbox-dispatcher.service.js'
import type { OutboxMeta } from '../outbox/outbox.types.js'

/** Au plus une livraison `page.updated` par page et par webhook sur cette durée. */
export const PAGE_UPDATE_WINDOW_MS = 60_000

@Injectable()
export class WebhookEvents implements OnModuleInit {
  constructor(
    private readonly outbox: OutboxDispatcher,
    private readonly webhooks: WebhookRepo,
    private readonly deliveries: DeliveryRepo,
    private readonly context: WebhookContextRepo,
  ) {}

  onModuleInit(): void {
    this.outbox.register((event, meta) => this.handle(event, meta))
  }

  async handle(event: DomainEvent, meta: OutboxMeta, now: Date = new Date()): Promise<void> {
    const resolved = await this.resolve(event)
    if (resolved === null) {
      return
    }
    const { projectId, subject } = resolved
    const targets = await this.webhooks.enabledFor(projectId, asWebhookEvent(event.name))
    if (targets.length === 0) {
      return
    }
    const project = await this.context.project(projectId)
    if (project === null) {
      return
    }
    const actor =
      event.actor === null ? null : toActor(event.actor, await this.context.actor(event.actor.id))
    const payload: StoredPayload = {
      event: event.name,
      occurredAt: meta.createdAt.toISOString(),
      project,
      actor,
      data: subject.data,
    }
    const coalesce = event.name === 'page.updated' ? PAGE_UPDATE_WINDOW_MS : null
    for (const webhook of targets) {
      await this.deliveries.enqueue(
        {
          id: deliveryIdFor(meta, webhook.id),
          webhookId: webhook.id,
          event: event.name,
          subjectId: subject.subjectId,
          payload,
        },
        now,
        coalesce,
      )
    }
  }

  /** Le projet et la ressource de l'événement ; `null` quand il ne doit rien produire (page restreinte, hors projet). */
  private async resolve(
    event: DomainEvent,
  ): Promise<{ projectId: string; subject: EventSubject } | null> {
    if ('pageId' in event) {
      const page = await this.context.page(event.pageId)
      if (page === null || page.projectId === null || page.restricted) {
        return null
      }

      return { projectId: page.projectId, subject: pageSubject(page) }
    }

    return { projectId: event.projectId, subject: subjectOf(event) }
  }
}
