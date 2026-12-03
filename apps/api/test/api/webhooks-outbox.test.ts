import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { MAX_ATTEMPTS, backoffMs } from '../../src/outbox/outbox-dispatcher.service.js'
import { OutboxWriter } from '../../src/outbox/outbox-writer.repo.js'
import { OutboxRepo } from '../../src/outbox/outbox.repo.js'
import { DeliveryRepo } from '../../src/webhooks/delivery.repo.js'
import { freshDispatcher, outboxRows, deliveryRows } from '../support/outbox-harness.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

describe('webhooks : outbox des changements', () => {
  let h: WebhookHarness

  beforeAll(async () => {
    h = await startWebhookHarness('WHO')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await h.clean()
  })

  const arrange = async (name = 'suite-hook') => {
    await h.allow()

    return h.hook({ name })
  }
  const create = (title = 'Un ticket') => createIssue(h.context, h.world, h.world.member, { title })

  describe('un processus qui s arrête entre la validation et la remise', () => {
    it('le changement attend dans l outbox, et un répartiteur neuf crée la livraison une seule fois', async () => {
      const hook = await arrange()
      expect((await create()).status).toBe(201)

      // Le processus s'arrête ici : la ligne est validée, aucune livraison n'existe.
      const [pending, ...rest] = await outboxRows(h)
      expect(rest).toEqual([])
      expect(pending).toMatchObject({ name: 'issue.created', processedAt: null, attempts: 0 })
      expect(pending?.projectId).toBe(h.world.projectId)
      expect(JSON.stringify(pending?.payload)).not.toContain('@')
      expect(await deliveryRows(h, hook.id)).toEqual([])

      const restarted = freshDispatcher(h)
      expect(await restarted.drain()).toBe(1)
      expect(await restarted.drain()).toBe(0)

      const [delivery, ...more] = await deliveryRows(h, hook.id)
      expect(more).toEqual([])
      expect(delivery).toMatchObject({ event: 'issue.created', state: 'pending' })
      expect((await outboxRows(h))[0]?.processedAt).not.toBeNull()
    })

    it('remettre une ligne déjà remise ne crée pas de seconde livraison : l identifiant se déduit de la ligne', async () => {
      const hook = await arrange()
      await create()
      const restarted = freshDispatcher(h)
      await restarted.drain()
      const [first] = await deliveryRows(h, hook.id)

      await h.context.prisma.domainEventOutbox.updateMany({
        data: { processedAt: null, claimedAt: null },
      })
      await restarted.drain()
      await freshDispatcher(h).drain()

      const rows = await deliveryRows(h, hook.id)
      expect(rows.map((row) => row.id)).toEqual([first?.id])
      await expect(
        h.context.prisma.webhookDelivery.create({
          data: {
            id: first?.id as string,
            webhookId: hook.id,
            event: 'issue.created',
            payload: {},
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' })
    })
  })

  describe('une transaction annulée', () => {
    it("n'écrit aucune ligne et ne crée aucune livraison", async () => {
      const hook = await arrange()
      const outbox = h.context.app.get(OutboxWriter)

      await expect(
        outbox.transaction(async (tx) => {
          await outbox.write(tx, {
            name: 'version.released',
            projectId: h.world.projectId,
            actor: null,
            version: { id: h.world.projectId, name: '1.0', releasedAt: null },
          })
          throw new Error('annulée')
        }),
      ).rejects.toThrow('annulée')

      expect(await outboxRows(h)).toEqual([])
      await freshDispatcher(h).drain()
      expect(await deliveryRows(h, hook.id)).toEqual([])
    })

    it("un changement refusé (version périmée) n'écrit rien dans l'outbox", async () => {
      await arrange()
      const created = await create()
      const stale = await send(
        h.context,
        h.world.member,
        'patch',
        `${h.world.base}/issues/${created.body.number}`,
        { title: 'Autre', version: created.body.version + 7 },
      )
      expect(stale.status).toBe(409)

      expect((await outboxRows(h)).map((row) => row.name)).toEqual(['issue.created'])
    })

    it("une erreur après l'écriture de la ligne annule aussi le changement : ticket et ligne partent ensemble", async () => {
      await arrange()
      const outbox = h.context.app.get(OutboxWriter)
      const original = outbox.write.bind(outbox)
      vi.spyOn(outbox, 'write').mockImplementation(async (tx, event) => {
        await original(tx, event)
        throw new Error('après la ligne')
      })

      expect((await create()).status).toBe(500)

      expect(await outboxRows(h)).toEqual([])
      expect(await h.context.prisma.issue.count({ where: { projectId: h.world.projectId } })).toBe(
        0,
      )
    })
  })

  describe('un écouteur qui échoue', () => {
    const failOnce = (nth: number) => {
      const repo = h.context.app.get(DeliveryRepo)
      const original = repo.enqueue.bind(repo)
      let calls = 0

      return vi.spyOn(repo, 'enqueue').mockImplementation((...args) => {
        calls += 1

        return calls === nth ? Promise.reject(new Error('en route')) : original(...args)
      })
    }

    it('en cours de route : la ligne est réessayée avec un délai, sans dupliquer ce qui existe déjà', async () => {
      const first = await arrange('premier')
      const second = await h.hook({ name: 'second' })
      await create()
      failOnce(2)
      const dispatcher = freshDispatcher(h)
      const now = new Date()

      expect(await dispatcher.runOnce(now)).toBe(true)
      const [row] = await outboxRows(h)
      expect(row).toMatchObject({ attempts: 1, lastError: 'listener_failed', processedAt: null })
      expect(row?.nextAttemptAt.getTime()).toBe(now.getTime() + backoffMs(1))
      expect(await deliveryRows(h, first.id)).toHaveLength(1)
      expect(await deliveryRows(h, second.id)).toHaveLength(0)
      expect(await dispatcher.runOnce(now)).toBe(false)

      expect(await dispatcher.runOnce(new Date(now.getTime() + backoffMs(1) + 1))).toBe(true)

      expect(await deliveryRows(h, first.id)).toHaveLength(1)
      expect(await deliveryRows(h, second.id)).toHaveLength(1)
      expect((await outboxRows(h))[0]).toMatchObject({ attempts: 2, lastError: null })
    })

    it('qui échoue toujours : la ligne est mise de côté, comptée, et ne retient pas les suivantes', async () => {
      const hook = await arrange()
      await create('Premier')
      const repo = h.context.app.get(DeliveryRepo)
      const original = repo.enqueue.bind(repo)
      const broken = vi.spyOn(repo, 'enqueue').mockRejectedValue(new Error('toujours'))
      const dispatcher = freshDispatcher(h)
      let at = Date.now()
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        expect(await dispatcher.runOnce(new Date(at))).toBe(true)
        at += 11 * 60_000
      }

      expect(await dispatcher.runOnce(new Date(at))).toBe(false)
      const [parked] = await outboxRows(h)
      expect(parked).toMatchObject({ attempts: MAX_ATTEMPTS, lastError: 'listener_failed' })
      expect(parked?.parkedAt).not.toBeNull()
      expect(await h.context.app.get(OutboxRepo).parkedCount()).toBe(1)

      broken.mockImplementation((...args) => original(...args))
      await create('Second')
      expect(await dispatcher.drain(10, new Date(at))).toBe(1)
      expect(
        (await deliveryRows(h, hook.id)).map(
          (row) => (row.payload as { data: { title: string } }).data.title,
        ),
      ).toEqual(['Second'])
    })
  })

  describe('l ordre par projet', () => {
    it('une ligne en attente retient les suivantes de son projet, pas celles des autres projets', async () => {
      const hook = await arrange()
      const other = await h.otherProject('WHQ')
      const otherHook = await send(h.context, other.admin, 'post', `${other.base}/webhooks`, {
        name: 'autre',
        url: h.receiver.url(),
        events: ['issue.created'],
      })
      for (const title of ['A', 'B', 'C']) {
        await create(title)
      }
      await createIssue(h.context, other, other.member, { title: 'Ailleurs' })
      const repo = h.context.app.get(DeliveryRepo)
      const original = repo.enqueue.bind(repo)
      let failed = false
      vi.spyOn(repo, 'enqueue').mockImplementation((...args) => {
        if (!failed && args[0].webhookId === hook.id) {
          failed = true

          return Promise.reject(new Error('une fois'))
        }

        return original(...args)
      })
      const dispatcher = freshDispatcher(h)
      const now = new Date()

      expect(await dispatcher.runOnce(now)).toBe(true)
      expect(await dispatcher.runOnce(now)).toBe(true)
      expect(await dispatcher.runOnce(now)).toBe(false)
      expect(await deliveryRows(h, hook.id)).toEqual([])
      expect(await deliveryRows(h, otherHook.body.id)).toHaveLength(1)

      expect(await dispatcher.drain(10, new Date(now.getTime() + backoffMs(1) + 1))).toBe(3)
      const titles = (await deliveryRows(h, hook.id)).map(
        (row) => (row.payload as { data: { title: string } }).data.title,
      )
      expect(titles).toEqual(['A', 'B', 'C'])
    })
  })
})
