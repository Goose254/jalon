/*
 * L'écouteur des changements : pour chaque changement, il cherche les webhooks actifs du projet qui demandent cet
 * événement et range une livraison par webhook. Sans webhook concerné, il n'écrit rien. La livraison est rangée juste
 * après l'écriture du changement : un arrêt du processus entre les deux perd l'événement (voir `docs/webhooks.md`).
 */

// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import type { OnModuleInit } from '@nestjs/common'

// -- Imports internes --
import { DeliveryRepo } from './delivery.repo.js'
import { WebhookContextRepo } from './webhook-context.repo.js'
import { asWebhookEvent, pageSubject, subjectOf, toActor } from './webhook-payload.js'
import type { EventSubject, StoredPayload } from './webhook-payload.js'
import { WebhookRepo } from './webhook.repo.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'

/** Au plus une livraison `page.updated` par page et par webhook sur cette durée. */
export const PAGE_UPDATE_WINDOW_MS = 60_000

@Injectable()
export class WebhookEvents implements OnModuleInit {
  constructor(
    private readonly bus: DomainEvents,
    private readonly webhooks: WebhookRepo,
    private readonly deliveries: DeliveryRepo,
    private readonly context: WebhookContextRepo,
  ) {}

  onModuleInit(): void {
    this.bus.on((event) => this.handle(event))
  }

  async handle(event: DomainEvent, now: Date = new Date()): Promise<void> {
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
      event.actor === null
        ? null
        : toActor(event.actor, await this.context.actor(event.actor.id))
    const payload: StoredPayload = {
      event: event.name,
      occurredAt: now.toISOString(),
      project,
      actor,
      data: subject.data,
    }
    const coalesce = event.name === 'page.updated' ? PAGE_UPDATE_WINDOW_MS : null
    for (const webhook of targets) {
      await this.deliveries.enqueue(
        { webhookId: webhook.id, event: event.name, subjectId: subject.subjectId, payload },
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
