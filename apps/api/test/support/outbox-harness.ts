/*
 * Outils des tests de l'outbox : un répartiteur neuf (le processus qui redémarre), la lecture des lignes de l'outbox
 * et le décompte des livraisons, sans passer par la remise automatique de `startWebhookHarness`.
 */

// -- Imports internes --
import type { WebhookHarness } from './webhooks.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { OutboxRepo } from '../../src/outbox/outbox.repo.js'
import { WebhookEvents } from '../../src/webhooks/webhook-events.service.js'

/** Un répartiteur qui n'a rien en mémoire, branché sur l'écouteur des webhooks, comme après un redémarrage. */
export const freshDispatcher = (h: WebhookHarness): OutboxDispatcher => {
  const app = h.context.app
  const dispatcher = new OutboxDispatcher(app.get(OutboxRepo), app.get(APP_CONFIG))
  const events = app.get(WebhookEvents)
  dispatcher.register((event, meta) => events.handle(event, meta))

  return dispatcher
}

/** Les lignes de l'outbox, de la plus ancienne à la plus récente. */
export const outboxRows = (h: WebhookHarness) =>
  h.context.prisma.domainEventOutbox.findMany({ orderBy: { seq: 'asc' } })

/** Les livraisons d'un webhook, lues sans remettre ce qui attend dans l'outbox. */
export const deliveryRows = (h: WebhookHarness, webhookId: string) =>
  h.context.prisma.webhookDelivery.findMany({
    where: { webhookId },
    orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
  })
