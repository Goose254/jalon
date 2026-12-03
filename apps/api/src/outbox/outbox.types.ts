// -- Imports internes --
import type { DomainEvent } from '../domain-events/domain-event.types.js'
import type { IssueView } from '../issues/issue.types.js'

/** Ce qu'un écouteur sait de la ligne de l'outbox qu'il traite : de quoi rendre son travail idempotent. */
export type OutboxMeta = {
  /** Identifiant de la ligne ; stable d'une remise à l'autre. */
  id: string
  /** Ordre d'écriture des lignes ; croissant. */
  seq: number
  /** Quand le changement a été écrit. */
  createdAt: Date
}

/**
 * Un écouteur de l'outbox est appelé au moins une fois par changement : il doit produire le même effet à la
 * deuxième remise qu'à la première, en s'appuyant sur `meta.id`.
 */
export type OutboxListener = (event: DomainEvent, meta: OutboxMeta) => Promise<void>

/** Une ligne prise par le répartiteur. */
export type ClaimedOutboxRow = OutboxMeta & {
  event: DomainEvent
  attempts: number
}

/** L'événement d'une écriture de ticket, construit sur le ticket tel que la transaction vient de le relire. */
export type IssueEventBuilder = (issue: IssueView) => DomainEvent
