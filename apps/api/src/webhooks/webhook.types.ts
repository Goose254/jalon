// -- Imports bibliothèques --
import type { WebhookDeliveryState, WebhookDisabledReason, WebhookEvent } from '@jalon/shared'

/** Un webhook tel que les administrateurs du projet le voient : jamais le secret. */
export type WebhookView = {
  id: string
  name: string
  url: string
  events: WebhookEvent[]
  enabled: boolean
  disabledReason: WebhookDisabledReason | null
  disabledAt: Date | null
  createdAt: Date
  updatedAt: Date
}

/** Réponse d'une création ou d'une rotation : le secret n'est rendu qu'ici, une seule fois. */
export type WebhookWithSecret = WebhookView & { secret: string }

/** La ligne du webhook, secret chiffré compris : réservée au serveur. */
export type WebhookRecord = WebhookView & {
  projectId: string
  secretSealed: string
  consecutiveFailures: number
}

/** Une livraison telle que la liste la montre : l'état de l'envoi, jamais la charge. */
export type DeliveryView = {
  id: string
  webhookId: string
  event: string
  state: WebhookDeliveryState
  attempts: number
  responseStatus: number | null
  durationMs: number | null
  error: string | null
  createdAt: Date
  nextAttemptAt: Date | null
  finishedAt: Date | null
}

/** Une livraison prise par le worker. */
export type ClaimedDelivery = {
  id: string
  webhookId: string
  event: string
  subjectId: string | null
  payload: unknown
  attempts: number
}

export type DestinationView = { id: string; host: string; createdAt: Date }
