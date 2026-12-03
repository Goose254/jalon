// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import type { DomainEvent, DomainEventListener } from './domain-event.types.js'
import { OutboxWriter } from '../outbox/outbox-writer.repo.js'

/**
 * Le canal des changements. Un changement part de deux façons : les dépôts l'écrivent dans l'outbox, dans la
 * transaction du changement (`OutboxWriter`), et les écouteurs qui exigent une remise garantie, comme les webhooks, le
 * reçoivent du répartiteur de l'outbox ; `emit` prévient les écouteurs au mieux (le courriel de changement de statut,
 * par exemple), sans garantie. Un service qui n'a pas encore d'écriture dans la transaction appelle `emit` sans
 * `recorded` : l'événement est alors écrit dans l'outbox à part, juste après le changement. Un écouteur qui échoue
 * n'annule ni ne retarde jamais le changement : l'erreur est journalisée sans son contenu.
 */
@Injectable()
export class DomainEvents {
  private readonly logger = new Logger(DomainEvents.name)
  private readonly listeners: DomainEventListener[] = []

  constructor(private readonly outbox: OutboxWriter) {}

  on(listener: DomainEventListener): void {
    this.listeners.push(listener)
  }

  /** `recorded` dit que l'événement est déjà dans l'outbox, écrit avec le changement. */
  async emit(event: DomainEvent, options: { recorded?: boolean } = {}): Promise<void> {
    if (options.recorded !== true) {
      try {
        await this.outbox.append(event)
      } catch {
        this.logger.warn(`Outbox write failed for ${event.name}`)
      }
    }
    for (const listener of this.listeners) {
      try {
        await listener(event)
      } catch {
        this.logger.warn(`Listener failed for ${event.name}`)
      }
    }
  }
}
