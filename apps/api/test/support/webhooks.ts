/*
 * Le montage commun des tests des webhooks : l'application complète (vraie base, vrai Valkey) avec un délai d'envoi
 * court, un projet avec ses personnes, un administrateur d'instance, un récepteur en processus et le worker à la main.
 */

// -- Imports bibliothèques --
import { Test } from '@nestjs/testing'

// -- Imports internes --
import { FakeMailTransport } from './accounts.js'
import type { AccountsContext } from './accounts.js'
import { send, withInstanceRole } from './people.js'
import type { Person } from './people.js'
import { purgeTickets, seedTicketWorld } from './tickets.js'
import type { TicketWorld } from './tickets.js'
import { startReceiver } from './webhook-receiver.js'
import type { Receiver } from './webhook-receiver.js'
import { AppModule } from '../../src/app.module.js'
import { configureApp } from '../../src/app.setup.js'
import { PrismaService } from '../../src/database/prisma.service.js'
import { InvitationService } from '../../src/identity/invitation.service.js'
import { MAIL_TRANSPORT } from '../../src/mail/mail.types.js'
import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { ValkeyService } from '../../src/valkey/valkey.service.js'
import { DeliveryWorker } from '../../src/webhooks/delivery-worker.service.js'
import { WEBHOOK_TUNING } from '../../src/webhooks/webhook-settings.js'
import type { WebhookTuning } from '../../src/webhooks/webhook-settings.js'

export const SUFFIX = '@webhooks.example.test'
const ALL_EVENTS = [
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
]

/** Le worker des livraisons, précédé de la remise des changements de l'outbox : les tests n'ont pas de boucle. */
export type DrivenWorker = Pick<DeliveryWorker, 'drain' | 'runOnce' | 'maintain'>

export type WebhookHarness = {
  context: AccountsContext
  receiver: Receiver
  /** Remet les changements en attente, puis envoie les livraisons prêtes. */
  worker: DrivenWorker
  /** Le worker seul, sans la remise de l'outbox. */
  rawWorker: DeliveryWorker
  dispatcher: OutboxDispatcher
  /** Réglages d'envoi modifiables par un test ; `clean` les remet à leur valeur de départ. */
  tuning: WebhookTuning
  readonly world: TicketWorld
  readonly instanceAdmin: Person
  /** Autorise l'hôte du récepteur (ou celui donné) dans la liste des destinations, par l'API. */
  allow: (host?: string) => Promise<void>
  /** Crée un webhook du projet par l'API ; rend son identifiant et son secret. */
  hook: (body?: Record<string, unknown>) => Promise<{ id: string; secret: string }>
  /** Les livraisons d'un webhook, de la plus ancienne à la plus récente, une fois les changements remis. */
  rows: (webhookId: string) => Promise<DeliveryRow[]>
  /** Un projet de plus avec son administrateur. */
  otherProject: (key: string) => Promise<TicketWorld>
  clean: () => Promise<void>
  close: () => Promise<void>
}

type DeliveryRow = {
  id: string
  event: string
  state: string
  attempts: number
  lastError: string | null
  responseStatus: number | null
  durationMs: number | null
  nextAttemptAt: Date
  payload: unknown
}

export const startWebhookHarness = async (key: string): Promise<WebhookHarness> => {
  const mail = new FakeMailTransport()
  const defaults = (): WebhookTuning => ({ timeoutMs: 400 })
  const tuning: WebhookTuning = defaults()
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(mail)
    .overrideProvider(WEBHOOK_TUNING)
    .useValue(tuning)
    .compile()
  const app = moduleRef.createNestApplication()
  configureApp(app)
  await app.init()
  const context: AccountsContext = {
    app,
    prisma: app.get(PrismaService),
    valkey: app.get(ValkeyService),
    mail,
    invitations: app.get(InvitationService),
    server: () => app.getHttpServer(),
  }
  const others = new Map<string, string>()
  const purge = async (): Promise<void> => {
    await context.prisma.webhookDestination.deleteMany({})
    await context.prisma.domainEventOutbox.deleteMany({})
    await purgeTickets(context, SUFFIX, [key, ...others.values()])
    others.clear()
  }
  await purge()
  const receiver = await startReceiver()
  const seed = async (): Promise<{ world: TicketWorld; instanceAdmin: Person }> => ({
    world: await seedTicketWorld(context, SUFFIX, key),
    instanceAdmin: await withInstanceRole(context, `hooks-admin${SUFFIX}`, 'instance-admin'),
  })
  let { world, instanceAdmin } = await seed()

  const allow = async (host: string = receiver.host): Promise<void> => {
    const created = await send(
      context,
      instanceAdmin,
      'post',
      '/api/admin/integrations/webhook-destinations',
      { host },
    )
    if (created.status !== 201) {
      throw new Error(`Destination refusée : ${created.status} ${JSON.stringify(created.body)}`)
    }
  }

  const hook = async (
    body: Record<string, unknown> = {},
  ): Promise<{ id: string; secret: string }> => {
    const created = await send(context, world.admin, 'post', `${world.base}/webhooks`, {
      name: 'suite-hook',
      url: receiver.url(),
      events: ALL_EVENTS,
      ...body,
    })
    if (created.status !== 201) {
      throw new Error(`Webhook refusé : ${created.status} ${JSON.stringify(created.body)}`)
    }

    return created.body as { id: string; secret: string }
  }

  const rawWorker = app.get(DeliveryWorker)
  const dispatcher = app.get(OutboxDispatcher)
  const worker: DrivenWorker = {
    drain: async (max, now) => {
      await dispatcher.drain()

      return rawWorker.drain(max, now)
    },
    runOnce: async (now) => {
      await dispatcher.drain()

      return rawWorker.runOnce(now)
    },
    maintain: (now, force) => rawWorker.maintain(now, force),
  }

  return {
    context,
    receiver,
    worker,
    rawWorker,
    dispatcher,
    tuning,
    get world() {
      return world
    },
    get instanceAdmin() {
      return instanceAdmin
    },
    allow,
    hook,
    rows: async (webhookId) => {
      await dispatcher.drain()

      return context.prisma.webhookDelivery.findMany({
        where: { webhookId },
        orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
      })
    },
    otherProject: async (otherKey) => {
      others.set(otherKey, otherKey)

      return seedTicketWorld(context, `.${otherKey.toLowerCase()}${SUFFIX}`, otherKey)
    },
    clean: async () => {
      await purge()
      Object.keys(tuning).forEach((name) => delete (tuning as Record<string, unknown>)[name])
      Object.assign(tuning, defaults())
      ;({ world, instanceAdmin } = await seed())
      receiver.reset()
      const keys = await context.valkey.client.keys('jalon:rl:*')
      if (keys.length > 0) {
        await context.valkey.client.del(...keys)
      }
    },
    close: async () => {
      await purge()
      await receiver.close()
      await context.app.close()
    },
  }
}
