// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { formatDestination, isDestinationAllowed, parseDestination } from './destination-pattern.js'
import { DestinationRepo } from './destination.repo.js'
import { webhookBadRequest } from './webhook-refusal.js'
import { WebhookSettings } from './webhook-settings.js'
import type { DestinationView } from './webhook.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { AddressRefusal, checkAddress } from '../outbound/address-policy.js'

/** La liste des destinations autorisées de l'instance et son effet sur les webhooks qui existent. */
@Injectable()
export class DestinationService {
  constructor(
    private readonly repo: DestinationRepo,
    private readonly audit: AuditService,
    private readonly settings: WebhookSettings,
  ) {}

  async list(): Promise<{ destinations: DestinationView[] }> {
    return { destinations: await this.repo.list() }
  }

  /** Ajoute un hôte : forme valide, et hors réseau interne en production sauf autorisation de l'environnement. */
  async add(caller: AuthzCaller, raw: string): Promise<DestinationView> {
    const parsed = parseDestination(raw)
    if (parsed === null) {
      throw webhookBadRequest('host_invalid')
    }
    try {
      checkAddress(
        `https://${parsed.host}${parsed.port === null ? '' : `:${parsed.port}`}`,
        this.settings.policy,
      )
    } catch (error) {
      throw error instanceof AddressRefusal ? webhookBadRequest('host_private_network') : error
    }
    const host = formatDestination(parsed)
    const created = await this.repo.add(host, caller.userId)
    if (created === null) {
      throw conflict('destination_exists')
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.destination_added',
      targetType: 'webhook_destination',
      targetId: created.id,
      data: { host },
    })

    return created
  }

  /** Retire un hôte et désactive les webhooks qui n'ont plus de destination autorisée ; rend leur nombre. */
  async remove(caller: AuthzCaller, id: string): Promise<{ disabledWebhooks: number }> {
    const removed = await this.repo.remove(
      id,
      (url, hosts) => isDestinationAllowed(new URL(url), hosts),
      new Date(),
    )
    if (removed === null) {
      throw new NotFoundException()
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'webhook.destination_removed',
      targetType: 'webhook_destination',
      targetId: id,
      data: { host: removed.host, disabledWebhooks: removed.disabled.map((webhook) => webhook.id) },
    })

    return { disabledWebhooks: removed.disabled.length }
  }
}
