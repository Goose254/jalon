/*
 * L'envoi d'une livraison : le corps JSON, les en-têtes signés et l'appel sortant. Le secret ne sort pas d'ici : il
 * signe `horodatage.corps` et n'apparaît ni dans un en-tête ni dans une erreur.
 */

// -- Imports bibliothèques --
import { WEBHOOK_PAYLOAD_VERSION } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { JALON_VERSION } from './jalon-version.js'
import { WebhookSettings } from './webhook-settings.js'
import { hmacSha256Hex } from '../crypto/hmac.js'
import { sendOutbound } from '../outbound/outbound-request.js'
import type { OutboundResponse } from '../outbound/outbound-request.js'

export type DeliveryToSend = {
  id: string
  event: string
  url: string
  secret: string
  body: string
}

/** Signature `v1=` : HMAC-SHA-256 de `horodatage.corps` avec le secret du webhook. */
export const signBody = (secret: string, timestamp: number, body: string): string =>
  `v1=${hmacSha256Hex(secret, `${timestamp}.${body}`)}`

@Injectable()
export class DeliverySender {
  constructor(private readonly settings: WebhookSettings) {}

  /** Envoie la livraison ; lève `OutboundError` quand rien n'a été répondu. */
  send(delivery: DeliveryToSend): Promise<OutboundResponse> {
    const timestamp = Math.floor(Date.now() / 1000)

    return sendOutbound({
      url: delivery.url,
      body: delivery.body,
      policy: this.settings.policy,
      timeoutMs: this.settings.timeoutMs,
      ...(this.settings.lookup === undefined ? {} : { lookup: this.settings.lookup }),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': `Jalon-Webhooks/${JALON_VERSION}`,
        'Jalon-Event': delivery.event,
        'Jalon-Delivery': delivery.id,
        'Jalon-Timestamp': String(timestamp),
        'Jalon-Signature': signBody(delivery.secret, timestamp, delivery.body),
        'Jalon-Webhook-Version': WEBHOOK_PAYLOAD_VERSION,
      },
    })
  }
}
