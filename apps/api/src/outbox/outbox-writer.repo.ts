// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { encodeEvent } from './outbox-codec.js'
import { OutboxDispatcher } from './outbox-dispatcher.service.js'
import type { Prisma } from '../database/generated/client.js'
import { PrismaService } from '../database/prisma.service.js'
import type { DomainEvent } from '../domain-events/domain-event.types.js'

/**
 * L'écriture des changements dans l'outbox. `write` prend le client de la transaction du changement : la ligne et le
 * changement sont validés ensemble ou pas du tout. `transaction` remplace
 * `prisma.$transaction` pour les dépôts qui écrivent des événements : une fois validée, elle réveille le répartiteur,
 * qui remet l'événement sans attendre son passage périodique.
 */
@Injectable()
export class OutboxWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: OutboxDispatcher,
  ) {}

  async write(tx: Prisma.TransactionClient, event: DomainEvent): Promise<void> {
    const { name, projectId, actorId, originRuleId, payload } = encodeEvent(event)
    await tx.domainEventOutbox.create({
      data: {
        name,
        projectId: projectId ?? (await this.pageProject(tx, event)),
        actorId,
        originRuleId,
        payload: payload as Prisma.InputJsonObject,
      },
    })
  }

  /** Pour un changement qui n'écrit rien d'autre : l'événement a sa propre transaction. */
  async append(event: DomainEvent): Promise<void> {
    await this.transaction((tx) => this.write(tx, event))
  }

  /** Une transaction ordinaire ; une fois validée, elle réveille le répartiteur pour qu'il remette ce qu'elle a écrit. */
  async transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const result = await this.prisma.$transaction(work)
    this.dispatcher.wake()

    return result
  }

  /** Le projet dont la base de connaissances contient la page : la clé d'ordre de ses événements. */
  private async pageProject(
    tx: Prisma.TransactionClient,
    event: DomainEvent,
  ): Promise<string | null> {
    if (!('pageId' in event)) {
      return null
    }
    const page = await tx.page.findUnique({
      where: { id: event.pageId },
      select: { space: { select: { projectId: true } } },
    })

    return page?.space.projectId ?? null
  }
}
