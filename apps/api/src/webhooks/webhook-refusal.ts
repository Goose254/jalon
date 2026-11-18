/*
 * Refus de validation des webhooks : un code stable (`reason`) et un texte fixe. Les conflits d'état sont des 409
 * (voir `authz/conflict.ts`).
 */

// -- Imports bibliothèques --
import { BadRequestException } from '@nestjs/common'

const BAD_REQUESTS = {
  host_invalid:
    'Cet hôte est invalide : un nom ou une adresse, un port éventuel, une étoile en tête au plus.',
  host_private_network: "Cet hôte est sur un réseau interne, que l'instance refuse.",
  url_invalid: "L'adresse doit être une adresse http ou https, sans identifiants ni fragment.",
  url_https_required: "L'adresse doit être en https.",
  url_private_network: "Cette adresse est sur un réseau interne, que l'instance refuse.",
  host_not_allowed: "L'hôte de cette adresse n'est pas dans la liste des destinations autorisées.",
} as const

export type WebhookBadRequestReason = keyof typeof BAD_REQUESTS

export const webhookBadRequest = (reason: WebhookBadRequestReason): BadRequestException =>
  new BadRequestException({ statusCode: 400, message: BAD_REQUESTS[reason], reason })
