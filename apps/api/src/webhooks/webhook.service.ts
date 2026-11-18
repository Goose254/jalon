// -- Imports bibliothèques --
import { WEBHOOK_MAX_PER_PROJECT } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { DeliveryRepo } from './delivery.repo.js'
import { isDestinationAllowed } from './destination-pattern.js'
import { DestinationRepo } from './destination.repo.js'
import { WebhookContextRepo } from './webhook-context.repo.js'
import { toActor } from './webhook-payload.js'
import type { StoredPayload } from './webhook-payload.js'
import { webhookBadRequest } from './webhook-refusal.js'
import { WebhookSettings } from './webhook-settings.js'
import { WebhookRepo } from './webhook.repo.js'
import type { WebhookPatch } from './webhook.repo.js'
import type { CreateWebhookBody, UpdateWebhookBody } from './webhook.schemas.js'
import type {
  DeliveryView,
  WebhookRecord,
  WebhookView,
  WebhookWithSecret,
} from './webhook.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { SecretBoxService } from '../crypto/secret-box.service.js'
import { generateToken } from '../crypto/token.js'
import { AddressRefusal, checkAddress } from '../outbound/address-policy.js'

const LIST_LIMIT = 100

const toView = (record: WebhookRecord): WebhookView => ({
  id: record.id,
  name: record.name,
  url: record.url,
  events: record.events,
  enabled: record.enabled,
  disabledReason: record.disabledReason,
  disabledAt: record.disabledAt,
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
})

const newSecret = (): string => `whsec_${generateToken()}`

/** Les webhooks d'un projet. Les routes ont déjà établi que l'appelant gère les webhooks du projet. */
@Injectable()
export class WebhookService {
  constructor(
    private readonly repo: WebhookRepo,
    private readonly deliveries: DeliveryRepo,
    private readonly destinations: DestinationRepo,
    private readonly context: WebhookContextRepo,
    private readonly secrets: SecretBoxService,
    private readonly audit: AuditService,
    private readonly settings: WebhookSettings,
  ) {}

  async list(projectId: string): Promise<{ webhooks: WebhookView[] }> {
    return { webhooks: (await this.repo.list(projectId)).map(toView) }
  }

  async create(
    caller: AuthzCaller,
    projectId: string,
    body: CreateWebhookBody,
  ): Promise<WebhookWithSecret> {
    if ((await this.repo.count(projectId)) >= WEBHOOK_MAX_PER_PROJECT) {
      throw conflict('webhook_limit')
    }
    const url = await this.checkedUrl(body.url)
    const secret = newSecret()
    const record = await this.repo.create({
      projectId,
      name: body.name,
      url,
      events: body.events,
      enabled: body.enabled ?? true,
      secretSealed: this.secrets.seal(secret),
      createdById: caller.userId,
    })
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.created',
      targetType: 'webhook',
      targetId: record.id,
      data: { projectId, name: record.name, host: new URL(url).host, events: record.events },
    })

    return { ...toView(record), secret }
  }

  /** Une adresse changée, ou un webhook réactivé, est revérifiée contre la liste des destinations d'aujourd'hui. */
  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateWebhookBody,
  ): Promise<WebhookView> {
    const current = await this.require(projectId, id)
    const patch: WebhookPatch = {}
    if (body.name !== undefined) {
      patch.name = body.name
    }
    if (body.events !== undefined) {
      patch.events = body.events
    }
    if (body.enabled !== undefined) {
      patch.enabled = body.enabled
    }
    if (body.url !== undefined || body.enabled === true) {
      patch.url = await this.checkedUrl(body.url ?? current.url)
    }
    const updated = await this.repo.update(projectId, id, patch)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.updated',
      targetType: 'webhook',
      targetId: id,
      data: { projectId, fields: Object.keys(body).sort() },
    })

    return toView(updated)
  }

  async remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const current = await this.require(projectId, id)
    if (!(await this.repo.remove(projectId, id))) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.deleted',
      targetType: 'webhook',
      targetId: id,
      data: { projectId, name: current.name },
    })
  }

  /** Génère un nouveau secret et le rend ; l'ancien ne vaut plus. */
  async rotateSecret(
    caller: AuthzCaller,
    projectId: string,
    id: string,
  ): Promise<WebhookWithSecret> {
    await this.require(projectId, id)
    const secret = newSecret()
    const updated = await this.repo.update(projectId, id, {
      secretSealed: this.secrets.seal(secret),
    })
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.secret_rotated',
      targetType: 'webhook',
      targetId: id,
      data: { projectId },
    })

    return { ...toView(updated), secret }
  }

  /** Range une livraison d'essai (événement `webhook.test`) que le worker envoie comme les autres. */
  async test(caller: AuthzCaller, projectId: string, id: string): Promise<{ id: string }> {
    const webhook = await this.require(projectId, id)
    if (!webhook.enabled) {
      throw conflict('webhook_disabled')
    }
    const project = await this.context.project(projectId)
    if (project === null) {
      throw new NotFoundException()
    }
    const now = new Date()
    const payload: StoredPayload = {
      event: 'webhook.test',
      occurredAt: now.toISOString(),
      project,
      actor: toActor(
        { kind: 'user', id: caller.userId },
        await this.context.actor(caller.userId),
      ),
      data: { webhookId: id },
    }
    const deliveryId = await this.deliveries.enqueue(
      { webhookId: id, event: 'webhook.test', subjectId: null, payload },
      now,
      null,
    )

    return { id: deliveryId }
  }

  async listDeliveries(projectId: string, id: string): Promise<{ deliveries: DeliveryView[] }> {
    await this.require(projectId, id)

    return { deliveries: await this.deliveries.list(id, LIST_LIMIT) }
  }

  /** Remet une livraison abandonnée en attente ; refusée quand elle ne l'est pas ou que le webhook est désactivé. */
  async replay(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    deliveryId: string,
  ): Promise<{ id: string; state: 'pending' }> {
    const webhook = await this.require(projectId, id)
    if (!(await this.deliveries.exists(id, deliveryId))) {
      throw new NotFoundException()
    }
    if (!webhook.enabled) {
      throw conflict('webhook_disabled')
    }
    if (!(await this.deliveries.replay(id, deliveryId, new Date()))) {
      throw conflict('delivery_not_dead')
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.delivery_replayed',
      targetType: 'webhook_delivery',
      targetId: deliveryId,
      data: { projectId, webhookId: id },
    })

    return { id: deliveryId, state: 'pending' }
  }

  private async require(projectId: string, id: string): Promise<WebhookRecord> {
    const record = await this.repo.find(projectId, id)
    if (record === null) {
      throw new NotFoundException()
    }

    return record
  }

  /** L'adresse normalisée, après le contrôle de la politique (HTTPS en production, hôte interne) et de la liste autorisée. */
  private async checkedUrl(raw: string): Promise<string> {
    let url: URL
    try {
      url = checkAddress(raw, this.settings.policy, { allowQuery: true })
    } catch (error) {
      if (error instanceof AddressRefusal) {
        throw webhookBadRequest(
          error.code === 'https_required'
            ? 'url_https_required'
            : error.code === 'private_network'
              ? 'url_private_network'
              : 'url_invalid',
        )
      }
      throw error
    }
    if (!isDestinationAllowed(url, await this.destinations.hosts())) {
      throw webhookBadRequest('host_not_allowed')
    }

    return url.href
  }
}
