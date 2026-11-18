// -- Imports bibliothèques --
import { Injectable, Logger } from '@nestjs/common'

// -- Imports internes --
import type { DomainEvent, DomainEventListener } from './domain-event.types.js'

/**
 * Le canal des changements : les services métier y signalent ce qui vient d'être écrit, les modules qui réagissent
 * (les webhooks, par exemple) y enregistrent un écouteur. Les services ne connaissent aucun écouteur. Un écouteur qui
 * échoue n'annule ni ne retarde jamais le changement : l'erreur est journalisée sans son contenu.
 */
@Injectable()
export class DomainEvents {
  private readonly logger = new Logger(DomainEvents.name)
  private readonly listeners: DomainEventListener[] = []

  on(listener: DomainEventListener): void {
    this.listeners.push(listener)
  }

  async emit(event: DomainEvent): Promise<void> {
    for (const listener of this.listeners) {
      try {
        await listener(event)
      } catch {
        this.logger.warn(`Listener failed for ${event.name}`)
      }
    }
  }
}
