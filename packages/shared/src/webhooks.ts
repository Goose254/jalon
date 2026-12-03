/*
 * Vocabulaire des webhooks sortants partagé entre l'API et l'interface : événements, états des livraisons et bornes.
 * Les noms d'événements et la forme des charges sont un contrat stable pour les récepteurs.
 */

/** Événements qu'un webhook de projet peut demander. */
export const WEBHOOK_EVENTS = [
  'issue.created',
  'issue.updated',
  'issue.transitioned',
  'issue.commented',
  'issue.deleted',
  'version.released',
  'sprint.started',
  'sprint.completed',
  'page.created',
  'page.updated',
  'page.archived',
] as const

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]

/** États d'une livraison : en attente, en cours, remise, abandonnée après trop d'échecs, ou écartée sans envoi. */
export const WEBHOOK_DELIVERY_STATES = ['pending', 'processing', 'done', 'dead', 'skipped'] as const

export type WebhookDeliveryState = (typeof WEBHOOK_DELIVERY_STATES)[number]

/** Motifs d'une désactivation : par la série d'échecs, ou parce que l'hôte a quitté la liste autorisée. */
export const WEBHOOK_DISABLED_REASONS = ['consecutive_failures', 'destination_removed'] as const

export type WebhookDisabledReason = (typeof WEBHOOK_DISABLED_REASONS)[number]

/** Valeur de l'en-tête `Jalon-Webhook-Version` : elle change quand la forme des charges change de façon incompatible. */
export const WEBHOOK_PAYLOAD_VERSION = '1'

export const WEBHOOK_NAME_MAX = 100
export const WEBHOOK_URL_MAX = 500
export const WEBHOOK_MAX_PER_PROJECT = 20
