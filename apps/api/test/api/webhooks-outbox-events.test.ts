import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { APP_CONFIG } from '../../src/config/config.module.js'
import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { OutboxDispatcher } from '../../src/outbox/outbox-dispatcher.service.js'
import { OutboxRepo } from '../../src/outbox/outbox.repo.js'
import { newPage, restrict, user } from '../support/documents.js'
import { deliveryRows, freshDispatcher, outboxRows } from '../support/outbox-harness.js'
import { send } from '../support/people.js'
import { DAY_1, DAY_2, enableSprints, sprint } from '../support/planning.js'
import { createIssue } from '../support/tickets.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

describe('webhooks : événements remis par l outbox', () => {
  let h: WebhookHarness

  beforeAll(async () => {
    h = await startWebhookHarness('WHV')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    vi.useRealTimers()
    await h.clean()
  })

  const arrange = async () => {
    await h.allow()

    return h.hook()
  }
  const space = async (): Promise<string> =>
    (await h.context.prisma.space.findUniqueOrThrow({ where: { projectId: h.world.projectId } })).id
  const bodies = () => h.receiver.requests.map((request) => JSON.parse(request.body))

  it('sprint.started et sprint.completed : le sprint (identifiant et nom), l auteur, rien de plus', async () => {
    await arrange()
    await enableSprints(h.context, h.world)
    const planned = await sprint(h.context, h.world, 'Sprint 1')
    const path = `${h.world.base}/sprints/${planned.id}`
    await send(h.context, h.world.lead, 'post', `${path}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })
    await send(h.context, h.world.lead, 'post', `${path}/complete`, { moveTo: 'backlog' })

    await h.worker.drain()

    const events = bodies()
    expect(events.map((body) => body.event)).toEqual(['sprint.started', 'sprint.completed'])
    for (const body of events) {
      expect(body.data).toEqual({ id: planned.id, name: 'Sprint 1' })
      expect(body.actor).toMatchObject({ kind: 'user', id: h.world.lead.id })
      expect(body.project).toEqual({ id: h.world.projectId, key: 'WHV' })
    }
  })

  it('un sprint démarré dans un projet reste dans ce projet : les webhooks des autres ne voient rien', async () => {
    const hook = await arrange()
    const other = await h.otherProject('WHY')
    await send(h.context, other.lead, 'put', `${other.base}/sprints/enabled`, { enabled: true })
    const planned = await send(h.context, other.lead, 'post', `${other.base}/sprints`, {
      name: 'S',
    })
    await send(h.context, other.lead, 'post', `${other.base}/sprints/${planned.body.id}/start`, {
      startDate: DAY_1,
      endDate: DAY_2,
    })
    await createIssue(h.context, other, other.member)

    await freshDispatcher(h).drain()

    expect((await outboxRows(h)).every((row) => row.projectId === other.projectId)).toBe(true)
    expect(await deliveryRows(h, hook.id)).toEqual([])
  })

  it('une page restreinte avant la remise ne produit rien, même si la ligne a été écrite publique', async () => {
    const hook = await arrange()
    const page = await newPage(h.context, await space(), 'Publique', null, h.world.admin)
    await send(h.context, h.world.admin, 'patch', `/api/pages/${page}`, { title: 'Publique 2' })
    expect((await outboxRows(h)).map((row) => row.name)).toEqual(['page.updated'])
    await restrict(h.context, h.world.admin, page, 'view', [user(h.world.admin)])

    await freshDispatcher(h).drain()

    expect(await deliveryRows(h, hook.id)).toEqual([])
    expect((await outboxRows(h)).every((row) => row.processedAt !== null)).toBe(true)
  })

  it('page.updated reste regroupé : plusieurs changements, une livraison par minute, le dernier titre', async () => {
    const hook = await arrange()
    const page = await newPage(h.context, await space(), 'A', null, h.world.admin)
    for (const title of ['A1', 'A2', 'A3']) {
      await send(h.context, h.world.member, 'patch', `/api/pages/${page}`, { title })
    }
    expect(await outboxRows(h)).toHaveLength(3)

    await freshDispatcher(h).drain()

    const rows = await deliveryRows(h, hook.id)
    expect(rows.map((row) => row.event)).toEqual(['page.updated'])
    expect((rows[0]?.payload as { data: { title: string } }).data.title).toBe('A3')
  })

  it('l écriture en co-édition produit sa ligne dans la transaction de l enregistrement', async () => {
    await arrange()
    const page = await newPage(h.context, await space(), 'Co-édité', null, h.world.admin)
    await h.context.prisma.domainEventOutbox.deleteMany({})

    const saved = await send(h.context, h.world.admin, 'put', `/api/pages/${page}/content`, {
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })
    expect(saved.status).toBe(200)

    const names = (await outboxRows(h)).map((row) => row.name)
    expect(names).toContain('page.updated')
    expect(names.every((name) => name === 'page.updated')).toBe(true)
  })

  it('les lignes remises sont élaguées après trois jours ; celles qui attendent restent', async () => {
    const day = 24 * 60 * 60 * 1000
    const now = new Date()
    const row = (processedAt: Date | null) => ({
      name: 'issue.deleted',
      projectId: h.world.projectId,
      payload: {},
      processedAt,
    })
    await h.context.prisma.domainEventOutbox.createMany({
      data: [row(new Date(now.getTime() - 5 * day)), row(new Date(now.getTime() - day)), row(null)],
    })

    await h.context.app.get(MaintenanceRunner).runJob('outbox.prune-processed', now)

    expect((await outboxRows(h)).map((entry) => entry.processedAt === null)).toEqual([false, true])
  })

  describe('cycle de vie du répartiteur', () => {
    const build = (nodeEnv: 'test' | 'development', listeners: number): OutboxDispatcher => {
      const app = h.context.app
      const dispatcher = new OutboxDispatcher(app.get(OutboxRepo), {
        ...app.get(APP_CONFIG),
        NODE_ENV: nodeEnv,
      })
      for (let index = 0; index < listeners; index += 1) {
        dispatcher.register(() => Promise.resolve())
      }

      return dispatcher
    }

    it("en test, ou sans écouteur, il ne démarre pas ; sinon il démarre avec l'application et s'arrête sans minuterie", async () => {
      vi.useFakeTimers()
      for (const quiet of [build('test', 1), build('development', 0)]) {
        quiet.onApplicationBootstrap()
        quiet.wake()
        expect(vi.getTimerCount()).toBe(0)
        await quiet.onApplicationShutdown()
      }

      const dispatcher = build('development', 1)
      dispatcher.onApplicationBootstrap()
      expect(vi.getTimerCount()).toBe(1)
      await dispatcher.onApplicationShutdown()
      expect(vi.getTimerCount()).toBe(0)
      dispatcher.wake()
      expect(vi.getTimerCount()).toBe(0)
    })

    it('sans écouteur il ne prend aucune ligne : les lignes attendent le processus qui les remet', async () => {
      await h.context.prisma.domainEventOutbox.create({
        data: { name: 'issue.deleted', projectId: h.world.projectId, payload: {} },
      })

      expect(await build('test', 0).runOnce()).toBe(false)

      expect((await outboxRows(h))[0]?.attempts).toBe(0)
    })
  })
})
