// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { DeliverySender } from './delivery-sender.js'
import { DeliveryWorker } from './delivery-worker.service.js'
import { DeliveryRepo } from './delivery.repo.js'
import { DestinationRepo } from './destination.repo.js'
import { DestinationService } from './destination.service.js'
import { DestinationsController } from './destinations.controller.js'
import { WebhookContextRepo } from './webhook-context.repo.js'
import { WebhookEvents } from './webhook-events.service.js'
import { WEBHOOK_TUNING, WebhookSettings } from './webhook-settings.js'
import { WebhookRepo } from './webhook.repo.js'
import { WebhookService } from './webhook.service.js'
import { WebhooksController } from './webhooks.controller.js'

/** Webhooks sortants : destinations autorisées, webhooks de projet, file des livraisons et son worker. */
@Module({
  providers: [
    { provide: WEBHOOK_TUNING, useValue: {} },
    WebhookSettings,
    DestinationRepo,
    DestinationService,
    WebhookRepo,
    WebhookService,
    DeliveryRepo,
    DeliverySender,
    DeliveryWorker,
    WebhookContextRepo,
    WebhookEvents,
  ],
  controllers: [DestinationsController, WebhooksController],
  exports: [DeliveryWorker],
})
export class WebhooksModule {}
