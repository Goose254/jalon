import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { MAX_ATTEMPTS, backoffMs } from '../../src/webhooks/delivery-policy.js'
import { DeliveryRepo } from '../../src/webhooks/delivery.repo.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'
import { signatureMatches } from '../support/webhook-receiver.js'
import { startWebhookHarness } from '../support/webhooks.js'
import type { WebhookHarness } from '../support/webhooks.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

describe('webhooks : livraison, nouveaux essais et abandon', () => {
  let h: WebhookHarness
  let since = new Date()

  beforeAll(async () => {
    h = await startWebhookHarness('WHD')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
    since = new Date()
  })

  const webhooks = (): string => `${h.world.base}/webhooks`
  const arrange = async (body: Record<string, unknown> = {}) => {
    await h.allow()

    return h.hook(body)
  }
  // Le changement est remis tout de suite, comme le fait le répartiteur dans l'application.
  const change = async () => {
    const created = await createIssue(h.context, h.world, h.world.member)
    await h.dispatcher.drain()

    return created
  }
  const row = async (id: string) => (await h.rows(id))[0]
  const audit = (action: string) =>
    h.context.prisma.auditEvent.findMany({ where: { action, createdAt: { gte: since } } })

  describe('un envoi', () => {
    it('une réponse 2xx remet la livraison, avec statut et durée, et la réponse est jetée', async () => {
      const hook = await arrange()
      h.receiver.respond({ status: 202, body: 'x'.repeat(200_000) })
      await change()

      await h.worker.drain()

      expect(await row(hook.id)).toMatchObject({
        state: 'done',
        attempts: 1,
        responseStatus: 202,
        lastError: null,
      })
      expect((await row(hook.id))?.durationMs).toBeGreaterThanOrEqual(0)
      const request = h.receiver.requests[0]
      expect(request?.method).toBe('POST')
      expect(request?.path).toBe('/hook')
      expect(
        signatureMatches(
          hook.secret,
          String(request?.headers['jalon-timestamp']),
          request?.body ?? '',
          String(request?.headers['jalon-signature']),
        ),
      ).toBe(true)
    })

    it("après une rotation, l'envoi suivant est signé avec le nouveau secret seulement", async () => {
      const hook = await arrange()
      const rotated = await send(
        h.context,
        h.world.admin,
        'post',
        `${webhooks()}/${hook.id}/rotate-secret`,
      )
      await change()

      await h.worker.drain()

      const request = h.receiver.requests[0]
      const check = (secret: string): boolean =>
        signatureMatches(
          secret,
          String(request?.headers['jalon-timestamp']),
          request?.body ?? '',
          String(request?.headers['jalon-signature']),
        )
      expect(check(rotated.body.secret as string)).toBe(true)
      expect(check(hook.secret)).toBe(false)
    })

    it("l'envoi d'essai est rangé, envoyé et listé sans sa charge", async () => {
      const hook = await arrange()

      const queued = await send(h.context, h.world.admin, 'post', `${webhooks()}/${hook.id}/test`)
      await h.worker.drain()

      expect(queued.status).toBe(202)
      const body = JSON.parse(h.receiver.requests[0]?.body ?? '{}')
      expect(body).toMatchObject({
        id: queued.body.id,
        event: 'webhook.test',
        project: { key: 'WHD' },
      })
      expect(Object.keys(body).sort()).toEqual([
        'actor',
        'data',
        'event',
        'id',
        'occurredAt',
        'project',
      ])
      const listed = await send(
        h.context,
        h.world.admin,
        'get',
        `${webhooks()}/${hook.id}/deliveries`,
      )
      expect(listed.status).toBe(200)
      expect(Object.keys(listed.body.deliveries[0]).sort()).toEqual([
        'attempts',
        'createdAt',
        'durationMs',
        'error',
        'event',
        'finishedAt',
        'id',
        'nextAttemptAt',
        'responseStatus',
        'state',
        'webhookId',
      ])
      expect(listed.body.deliveries[0]).toMatchObject({
        state: 'done',
        responseStatus: 200,
        attempts: 1,
      })
      expect(listed.text).not.toContain('payload')
      expect(listed.text).not.toContain('WHD')
    })

    it("un webhook désactivé ne reçoit pas d'essai (409)", async () => {
      const hook = await arrange({ enabled: false })

      const response = await send(h.context, h.world.admin, 'post', `${webhooks()}/${hook.id}/test`)

      expect(response.status).toBe(409)
      expect(response.body.reason).toBe('webhook_disabled')
    })
  })

  describe('nouveaux essais', () => {
    it.each([500, 502, 503, 408, 429])(
      'une réponse %i est réessayée avec un délai croissant, sous le même identifiant',
      async (status) => {
        const hook = await arrange()
        h.receiver.respond({ status })
        await change()
        const now = new Date()

        await h.worker.runOnce(now)
        const first = await row(hook.id)
        expect(first).toMatchObject({
          state: 'pending',
          attempts: 1,
          lastError: `http_${status}`,
          responseStatus: status,
        })
        expect(first?.nextAttemptAt.getTime()).toBe(now.getTime() + backoffMs(1))
        expect(await h.worker.runOnce(new Date(now.getTime() + backoffMs(1) - 1))).toBe(false)

        const later = new Date(now.getTime() + backoffMs(1))
        await h.worker.runOnce(later)
        const second = await row(hook.id)
        expect(second?.attempts).toBe(2)
        expect(second?.nextAttemptAt.getTime()).toBe(later.getTime() + backoffMs(2))
        expect(backoffMs(2)).toBe(2 * backoffMs(1))
        const [a, b] = h.receiver.requests
        expect(a?.headers['jalon-delivery']).toBe(b?.headers['jalon-delivery'])
        expect(a?.body).toBe(b?.body)
      },
    )

    it('Retry-After repousse le prochain essai, dans une borne', async () => {
      const hook = await arrange()
      h.receiver.respond({ status: 429, headers: { 'Retry-After': '900' } })
      await change()
      const now = new Date()
      await h.worker.runOnce(now)
      expect((await row(hook.id))?.nextAttemptAt.getTime()).toBe(now.getTime() + 900_000)

      const next = new Date(now.getTime() + 900_000)
      h.receiver.respond({ status: 503, headers: { 'Retry-After': '99999999' } })
      await h.worker.runOnce(next)
      expect((await row(hook.id))?.nextAttemptAt.getTime()).toBe(next.getTime() + HOUR)

      const last = new Date(next.getTime() + HOUR)
      h.receiver.respond({ status: 503, headers: { 'Retry-After': String(2) } })
      await h.worker.runOnce(last)
      expect((await row(hook.id))?.nextAttemptAt.getTime()).toBe(last.getTime() + backoffMs(3))
    })

    it('une connexion coupée et un délai dépassé sont réessayés avec un code court', async () => {
      const hook = await arrange()
      h.receiver.respond({ closeSocket: true })
      await change()
      const now = new Date()
      await h.worker.runOnce(now)
      expect(await row(hook.id)).toMatchObject({
        state: 'pending',
        lastError: 'network',
        responseStatus: null,
      })

      // Le récepteur attend bien plus que le délai permis : l'envoi doit rendre la main avant sa réponse, même sur
      // une machine chargée.
      h.receiver.respond({ delayMs: 10_000 })
      const started = Date.now()
      await h.worker.runOnce(new Date(now.getTime() + backoffMs(1)))
      expect(Date.now() - started).toBeLessThan(6_000)
      expect(await row(hook.id)).toMatchObject({
        state: 'pending',
        attempts: 2,
        lastError: 'timeout',
      })
    })

    it('abandonne au maximum de tentatives, et ne reprend plus', async () => {
      const hook = await arrange()
      h.receiver.respond({ status: 500 })
      await change()
      let now = new Date()
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        expect(await h.worker.runOnce(now)).toBe(true)
        now = new Date(now.getTime() + 3 * HOUR)
      }

      expect(await row(hook.id)).toMatchObject({
        state: 'dead',
        attempts: MAX_ATTEMPTS,
        lastError: 'http_500',
      })
      expect(await h.worker.runOnce(now)).toBe(false)
      expect(h.receiver.requests).toHaveLength(MAX_ATTEMPTS)
    })

    it.each([400, 401, 404, 410, 422])(
      'une réponse %i est abandonnée tout de suite',
      async (status) => {
        const hook = await arrange()
        h.receiver.respond({ status })
        await change()

        await h.worker.drain()

        expect(await row(hook.id)).toMatchObject({
          state: 'dead',
          attempts: 1,
          lastError: `http_${status}`,
        })
        expect(h.receiver.requests).toHaveLength(1)
      },
    )

    it("une redirection n'est pas suivie et la livraison est abandonnée", async () => {
      const hook = await arrange()
      h.receiver.respond((count) =>
        count === 1 ? { redirectTo: h.receiver.url('/ailleurs') } : {},
      )
      await change()

      await h.worker.drain()

      expect(await row(hook.id)).toMatchObject({
        state: 'dead',
        attempts: 1,
        lastError: 'redirect',
        responseStatus: 302,
      })
      expect(h.receiver.requests.map((request) => request.path)).toEqual(['/hook'])
    })
  })

  describe('rejeu', () => {
    it("remet une livraison abandonnée en attente, et l'envoie sous le même identifiant", async () => {
      const hook = await arrange()
      h.receiver.respond({ status: 404 })
      await change()
      await h.worker.drain()
      const dead = await row(hook.id)
      const replayPath = `${webhooks()}/${hook.id}/deliveries/${dead?.id}/replay`

      h.receiver.respond({ status: 200 })
      const replayed = await send(h.context, h.world.admin, 'post', replayPath)

      expect(replayed.body).toEqual({ id: dead?.id, state: 'pending' })
      expect(await row(hook.id)).toMatchObject({ state: 'pending', attempts: 0, lastError: null })
      await h.worker.drain()
      expect(await row(hook.id)).toMatchObject({ state: 'done', attempts: 1 })
      expect(h.receiver.requests.map((request) => request.headers['jalon-delivery'])).toEqual([
        dead?.id,
        dead?.id,
      ])
      expect(await audit('webhook.delivery_replayed')).toHaveLength(1)
    })

    it("refuse de rejouer une livraison qui n'est pas abandonnée, inconnue ou d'un webhook désactivé", async () => {
      const hook = await arrange()
      await change()
      const pending = await row(hook.id)
      const path = (id: string): string => `${webhooks()}/${hook.id}/deliveries/${id}/replay`

      const notDead = await send(h.context, h.world.admin, 'post', path(pending?.id ?? ''))
      const unknown = await send(
        h.context,
        h.world.admin,
        'post',
        path('00000000-0000-7000-8000-000000000009'),
      )
      await send(h.context, h.world.admin, 'patch', `${webhooks()}/${hook.id}`, { enabled: false })
      const disabled = await send(h.context, h.world.admin, 'post', path(pending?.id ?? ''))

      expect([notDead.status, notDead.body.reason]).toEqual([409, 'delivery_not_dead'])
      expect(unknown.status).toBe(404)
      expect([disabled.status, disabled.body.reason]).toEqual([409, 'webhook_disabled'])
    })
  })

  describe('ordre et concurrence', () => {
    it("un webhook retient les suivantes tant qu'une livraison attend son prochain essai, puis les envoie dans l'ordre", async () => {
      const hook = await arrange()
      h.receiver.respond((count) => (count === 1 ? { status: 500 } : {}))
      const one = await change()
      const two = await change()
      const now = new Date()

      expect(await h.worker.drain(10, now)).toBe(1)
      expect(await h.worker.drain(10, new Date(now.getTime() + MINUTE / 2))).toBe(0)
      expect(await h.worker.drain(10, new Date(now.getTime() + backoffMs(1)))).toBe(2)

      const keys = h.receiver.requests.map((request) => JSON.parse(request.body).data.key)
      expect(keys).toEqual([one.body.key, one.body.key, two.body.key])
      expect(await h.rows(hook.id)).toHaveLength(2)
    })

    it('un webhook en difficulté ne retient pas ceux des autres', async () => {
      const slow = await arrange({ name: 'lent' })
      const fast = await h.hook({ name: 'rapide', url: h.receiver.url('/rapide') })
      h.receiver.respond((count) =>
        h.receiver.requests[count - 1]?.path === '/rapide' ? {} : { status: 500 },
      )
      await change()

      await h.worker.drain()

      expect((await row(slow.id))?.state).toBe('pending')
      expect((await row(fast.id))?.state).toBe('done')
    })

    it('deux workers ne prennent jamais deux livraisons du même webhook à la fois', async () => {
      const hook = await arrange()
      await change()
      await change()
      const repo = h.context.app.get(DeliveryRepo)

      const claims = await Promise.all([repo.claim(new Date()), repo.claim(new Date())])

      expect(claims.filter((claim) => claim !== null)).toHaveLength(1)
      expect((await h.rows(hook.id)).map((entry) => entry.state).sort()).toEqual([
        'pending',
        'processing',
      ])
    })
  })

  describe('désactivation automatique', () => {
    it("après une série d'abandons, le webhook est désactivé, avec une trace et un motif ; la réactivation est manuelle", async () => {
      h.tuning.disableAfter = 3
      const hook = await arrange()
      h.receiver.respond({ status: 404 })
      for (let n = 0; n < 3; n += 1) {
        await change()
      }

      await h.worker.drain()

      const listed = await send(h.context, h.world.admin, 'get', webhooks())
      expect(listed.body.webhooks[0]).toMatchObject({
        enabled: false,
        disabledReason: 'consecutive_failures',
      })
      expect(listed.body.webhooks[0].disabledAt).not.toBeNull()
      const [trace] = await audit('webhook.disabled_auto')
      expect(trace).toMatchObject({ actorId: null, targetId: hook.id })
      expect(JSON.stringify(trace?.data)).not.toContain(hook.secret)

      await change()
      expect(await h.rows(hook.id)).toHaveLength(3)

      const back = await send(h.context, h.world.admin, 'patch', `${webhooks()}/${hook.id}`, {
        enabled: true,
      })
      expect(back.body).toMatchObject({ enabled: true, disabledReason: null })
      await change()
      expect(await h.rows(hook.id)).toHaveLength(4)
    })

    it("un envoi réussi remet la série à zéro : le seuil compte des abandons d'affilée", async () => {
      h.tuning.disableAfter = 3
      const hook = await arrange()
      const statuses = [404, 404, 200, 404, 404]
      h.receiver.respond((count) => ({ status: statuses[count - 1] ?? 200 }))
      for (let n = 0; n < statuses.length; n += 1) {
        await change()
      }

      await h.worker.drain()

      const stored = await h.context.prisma.webhook.findUniqueOrThrow({ where: { id: hook.id } })
      expect(stored).toMatchObject({ enabled: true, consecutiveFailures: 2 })
      expect(await audit('webhook.disabled_auto')).toHaveLength(0)
    })

    it('le seuil par défaut est de 20 abandons', async () => {
      const { WebhookSettings } = await import('../../src/webhooks/webhook-settings.js')

      expect(h.context.app.get(WebhookSettings).disableAfter).toBe(20)
    })
  })
})
