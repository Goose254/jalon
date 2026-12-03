import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { AuditService } from '../../src/audit/audit.service.js'
import { APP_CONFIG } from '../../src/config/config.module.js'
import { SecretBoxService } from '../../src/crypto/secret-box.service.js'
import { DeliverySender } from '../../src/webhooks/delivery-sender.js'
import { DeliveryWorker } from '../../src/webhooks/delivery-worker.service.js'
import { DeliveryRepo } from '../../src/webhooks/delivery.repo.js'
import { DestinationRepo } from '../../src/webhooks/destination.repo.js'
import { WebhookContextRepo } from '../../src/webhooks/webhook-context.repo.js'
import { WebhookSettings } from '../../src/webhooks/webhook-settings.js'
import { WebhookRepo } from '../../src/webhooks/webhook.repo.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'
import type { WebhookHarness } from '../support/webhooks.js'
import { startWebhookHarness } from '../support/webhooks.js'

const DAY = 24 * 60 * 60_000
const PERMISSIVE = { requireHttps: false, allowPrivateNetworks: true }
const NO_PRIVATE = { requireHttps: false, allowPrivateNetworks: false }

describe('webhooks : liste autorisée et adresses au moment de l envoi', () => {
  let h: WebhookHarness

  beforeAll(async () => {
    h = await startWebhookHarness('WHS')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  // Le changement est remis tout de suite, comme le fait le répartiteur dans l'application.
  const change = async () => {
    const created = await createIssue(h.context, h.world, h.world.member)
    await h.dispatcher.drain()

    return created
  }
  const row = async (id: string) => (await h.rows(id))[0]
  const port = (): string => h.receiver.host.split(':')[1] ?? ''

  describe("liste autorisée à l'envoi", () => {
    it("un hôte retiré entre la création et l'envoi : le webhook est désactivé et la livraison écartée", async () => {
      await h.allow()
      const hook = await h.hook()
      await change()
      const entry = await h.context.prisma.webhookDestination.findFirstOrThrow()

      const removed = await send(
        h.context,
        h.instanceAdmin,
        'delete',
        `/api/admin/integrations/webhook-destinations/${entry.id}`,
      )
      await h.worker.drain()

      expect(removed.body).toEqual({ disabledWebhooks: 1 })
      expect(await row(hook.id)).toMatchObject({ state: 'skipped', lastError: 'webhook_disabled' })
      expect(h.receiver.requests).toEqual([])
    })

    it("un hôte qui n'est plus dans la liste sans que le webhook ait été désactivé n'est pas joint", async () => {
      await h.allow()
      const hook = await h.hook()
      await change()
      await h.context.prisma.webhookDestination.deleteMany({})

      await h.worker.drain()

      expect(await row(hook.id)).toMatchObject({
        state: 'dead',
        lastError: 'destination_not_allowed',
      })
      expect(h.receiver.requests).toEqual([])
    })
  })

  describe('adresses refusées au moment de la connexion', () => {
    it('une adresse interne qui devient refusée après la création est refusée à l envoi', async () => {
      await h.allow()
      const hook = await h.hook()
      await change()
      h.tuning.policy = NO_PRIVATE

      await h.worker.drain()

      expect(await row(hook.id)).toMatchObject({
        state: 'dead',
        attempts: 1,
        lastError: 'address_refused',
      })
      expect(h.receiver.requests).toEqual([])
    })

    it('un nom en .localhost est refusé de la même façon', async () => {
      await h.allow(`app.localhost:${port()}`)
      const hook = await h.hook({ url: `http://app.localhost:${port()}/hook` })
      await change()
      h.tuning.policy = NO_PRIVATE

      await h.worker.drain()

      expect((await row(hook.id))?.lastError).toBe('address_refused')
      expect(h.receiver.requests).toEqual([])
    })

    it("un nom qui se résout autrement qu'à la configuration (rebinding) est refusé sur l'adresse réellement jointe", async () => {
      await h.allow(`hooks.example.com:${port()}`)
      const resolved: string[] = []
      h.tuning.lookup = (hostname, options, callback) => {
        resolved.push(hostname)
        if (options.all === true) {
          callback(null, [{ address: '127.0.0.1', family: 4 }])
        } else {
          callback(null, '127.0.0.1', 4)
        }
      }
      h.tuning.policy = PERMISSIVE
      const hook = await h.hook({ url: `http://hooks.example.com:${port()}/hook` })
      await change()

      await h.worker.drain()

      expect(await row(hook.id)).toMatchObject({ state: 'done' })
      expect(h.receiver.requests).toHaveLength(1)
      expect(h.receiver.requests[0]?.headers['host']).toBe(`hooks.example.com:${port()}`)
      expect(resolved).toContain('hooks.example.com')

      h.tuning.policy = NO_PRIVATE
      await change()
      await h.worker.drain()

      const rows = await h.rows(hook.id)
      expect(rows.map((entry) => [entry.state, entry.lastError])).toEqual([
        ['done', null],
        ['dead', 'address_refused'],
      ])
      expect(h.receiver.requests).toHaveLength(1)
      expect(resolved.length).toBeGreaterThanOrEqual(2)
    })

    it('un nom dont une seule des adresses est interne est refusé', async () => {
      await h.allow(`hooks.example.com:${port()}`)
      h.tuning.lookup = (_hostname, options, callback) => {
        const list = [
          { address: '93.184.216.34', family: 4 },
          { address: '127.0.0.1', family: 4 },
        ]
        if (options.all === true) {
          callback(null, list)
        } else {
          callback(null, list[0]?.address ?? '', 4)
        }
      }
      h.tuning.policy = PERMISSIVE
      const hook = await h.hook({ url: `http://hooks.example.com:${port()}/hook` })
      await change()
      h.tuning.policy = NO_PRIVATE

      await h.worker.drain()

      expect((await row(hook.id))?.lastError).toBe('address_refused')
      expect(h.receiver.requests).toEqual([])
    })
  })

  describe('cycle de vie du worker', () => {
    const build = (nodeEnv: 'test' | 'development'): DeliveryWorker => {
      const app = h.context.app
      const config = { ...app.get(APP_CONFIG), NODE_ENV: nodeEnv }

      return new DeliveryWorker(
        app.get(DeliveryRepo),
        app.get(WebhookRepo),
        app.get(DestinationRepo),
        app.get(WebhookContextRepo),
        app.get(DeliverySender),
        app.get(SecretBoxService),
        app.get(AuditService),
        app.get(WebhookSettings),
        config,
      )
    }

    it("en test il ne démarre pas ; hors test il démarre avec l'application et s'arrête sans minuterie", async () => {
      vi.useFakeTimers()
      try {
        const quiet = build('test')
        quiet.onApplicationBootstrap()
        expect(vi.getTimerCount()).toBe(0)
        await quiet.onApplicationShutdown()

        const worker = build('development')
        worker.onApplicationBootstrap()
        expect(vi.getTimerCount()).toBe(1)
        await worker.onApplicationShutdown()
        expect(vi.getTimerCount()).toBe(0)
        worker.onApplicationBootstrap()
        expect(vi.getTimerCount()).toBe(0)
      } finally {
        vi.useRealTimers()
      }
    })

    it("la boucle envoie les livraisons prêtes, et plus rien ne part après l'arrêt", async () => {
      await h.allow()
      const hook = await h.hook()
      const worker = build('development')
      await change()

      worker.onApplicationBootstrap()
      await vi.waitFor(async () => expect((await row(hook.id))?.state).toBe('done'), {
        timeout: 5_000,
      })
      await worker.onApplicationShutdown()
      const sent = h.receiver.requests.length
      await change()
      await new Promise((resolve) => setTimeout(resolve, 2_500))

      expect(h.receiver.requests).toHaveLength(sent)
      expect((await h.rows(hook.id)).map((entry) => entry.state)).toEqual(['done', 'pending'])
    })
  })

  describe('entretien', () => {
    it('supprime les livraisons terminées depuis plus de 14 jours, et seulement celles-là', async () => {
      await h.allow()
      const hook = await h.hook()
      const now = new Date()
      const make = (state: 'done' | 'dead' | 'skipped' | 'pending', ageDays: number) =>
        h.context.prisma.webhookDelivery.create({
          data: {
            webhookId: hook.id,
            event: 'issue.created',
            payload: {},
            state,
            finishedAt: state === 'pending' ? null : new Date(now.getTime() - ageDays * DAY),
            createdAt: new Date(now.getTime() - ageDays * DAY),
          },
        })
      const old = [await make('done', 15), await make('dead', 20), await make('skipped', 15)]
      const kept = [await make('done', 13), await make('dead', 1), await make('pending', 30)]

      await h.worker.maintain(now, true)

      const left = (await h.rows(hook.id)).map((entry) => entry.id)
      expect(left.sort()).toEqual(kept.map((entry) => entry.id).sort())
      expect(left).not.toEqual(expect.arrayContaining(old.map((entry) => entry.id)))
    })

    it('reprend une livraison laissée en cours par un worker arrêté en route', async () => {
      await h.allow()
      const hook = await h.hook()
      await change()
      const now = new Date(Date.now() + 60_000)
      await h.context.app.get(DeliveryRepo).claim(now)
      expect((await row(hook.id))?.state).toBe('processing')

      await h.worker.maintain(new Date(now.getTime() + 5 * 60_000))
      expect((await row(hook.id))?.state).toBe('processing')
      await h.worker.maintain(new Date(now.getTime() + 11 * 60_000))

      expect((await row(hook.id))?.state).toBe('pending')
      expect(await h.worker.drain(10, new Date(now.getTime() + 12 * 60_000))).toBe(1)
      expect((await row(hook.id))?.state).toBe('done')
    })
  })
})
