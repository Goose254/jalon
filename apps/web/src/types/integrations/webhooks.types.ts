// -- Imports bibliothèques --
import type { WebhookDeliveryState, WebhookDisabledReason, WebhookEvent } from '@jalon/shared'

/** Hôte autorisé comme destination des webhooks */
export type WebhookDestination = {
  id: string
  host: string
  createdAt: string
}

/** Webhook d'un projet : jamais son secret */
export type Webhook = {
  id: string
  name: string
  url: string
  events: WebhookEvent[]
  enabled: boolean
  disabledReason: WebhookDisabledReason | null
  disabledAt: string | null
  createdAt: string
  updatedAt: string
}

/** Réponse d'une création ou d'une rotation : le secret de signature, servi cette seule fois */
export type WebhookWithSecret = Webhook & { secret: string }

/** Saisie de la création d'un webhook */
export type NewWebhookInput = {
  name: string
  url: string
  events: WebhookEvent[]
  enabled: boolean
}

/** Changement d'un webhook : les champs absents restent inchangés */
export type WebhookChange = Partial<NewWebhookInput>

/** Modification d'un webhook */
export type UpdateWebhookInput = {
  id: string
  change: WebhookChange
}

/** Livraison d'un webhook : l'état de l'envoi, jamais la charge */
export type WebhookDelivery = {
  id: string
  webhookId: string
  event: string
  state: WebhookDeliveryState
  attempts: number
  responseStatus: number | null
  durationMs: number | null
  error: string | null
  createdAt: string
  nextAttemptAt: string | null
  finishedAt: string | null
}

/** Rejeu d'une livraison abandonnée */
export type ReplayDeliveryInput = {
  webhookId: string
  deliveryId: string
}

/** Résultat de la suppression d'une destination : le nombre de webhooks désactivés avec elle */
export type RemovedDestination = {
  disabledWebhooks: number
}
