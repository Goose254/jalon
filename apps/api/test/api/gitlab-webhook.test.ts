import request from 'supertest'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { EventDispatcher } from '../../src/gitlab/events/event-dispatcher.service.js'
import { HOOK_BODY_MAX_BYTES } from '../../src/gitlab/hooks/hook-body.js'
import { RateLimitService } from '../../src/rate-limit/rate-limit.service.js'
import { mergeRequestPayload } from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'

const NOT_FOUND = { statusCode: 404, message: 'Introuvable.' }
const UNKNOWN = '00000000-0000-7000-8000-000000000009'

describe('GitLab : récepteur de webhooks', () => {
  let h: GitlabHarness
  let linkId: string
  let secret: string

  beforeAll(async () => {
    h = await startGitlabHarness('GLW')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await h.clean()
  })

  const arrange = async (): Promise<void> => {
    const connection = await h.connect()
    ;({ id: linkId, secret } = await h.link(connection.id))
  }
  const events = () =>
    h.context.prisma.gitlabEvent.findMany({ where: { linkId }, orderBy: { id: 'asc' } })
  const payload = (iid = 1): Record<string, unknown> =>
    mergeRequestPayload(h.gitlabProject, { iid, action: 'open' })

  it('répond 202 sans corps, range l événement tel quel et ne traite rien', async () => {
    await arrange()
    const response = await h.deliver(linkId, secret, payload(), { 'Idempotency-Key': 'delivery-1' })

    expect(response.status).toBe(202)
    expect(response.text).toBe('')
    const [stored, ...others] = await events()
    expect(others).toHaveLength(0)
    expect(stored).toMatchObject({
      kind: 'merge_request',
      state: 'pending',
      attempts: 0,
      deliveryId: 'delivery-1',
    })
    expect(stored?.payload).toMatchObject({ object_kind: 'merge_request' })
    expect(await h.context.prisma.gitlabMergeRequest.count()).toBe(0)
  })

  it('répond le même 404 à un lien inconnu, mal formé, désactivé, un secret faux ou absent', async () => {
    await arrange()
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: false,
    })
    const bodies: unknown[] = []
    const record = async (response: request.Test): Promise<void> => {
      const done = await response
      expect(done.status).toBe(404)
      bodies.push(done.body)
    }
    await record(h.deliver(linkId, secret, payload()))
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: true,
    })
    await record(h.deliver(linkId, 'not-the-secret', payload()))
    await record(h.deliver(UNKNOWN, secret, payload()))
    await record(h.deliver('pas-un-identifiant', secret, payload()))
    await record(request(h.context.server()).post(`/hooks/gitlab/${linkId}`).send(payload()))

    expect(bodies.every((body) => JSON.stringify(body) === JSON.stringify(NOT_FOUND))).toBe(true)
    expect(await events()).toHaveLength(0)
  })

  it('ignore une livraison déjà connue : par son identifiant, sinon par l empreinte du corps', async () => {
    await arrange()
    await h.deliver(linkId, secret, payload(1), { 'Idempotency-Key': 'same' })
    expect(
      (await h.deliver(linkId, secret, payload(2), { 'Idempotency-Key': 'same' })).status,
    ).toBe(202)
    expect(await events()).toHaveLength(1)

    await h.deliver(linkId, secret, payload(3))
    expect((await h.deliver(linkId, secret, payload(3))).status).toBe(202)
    await h.deliver(linkId, secret, payload(4))
    expect(await events()).toHaveLength(3)
  })

  it('plafonne le corps à 1 Mo en flux, au-delà de la limite de l analyseur ordinaire', async () => {
    await arrange()
    const padded = (bytes: number): Record<string, unknown> => ({
      ...payload(),
      padding: 'x'.repeat(bytes),
    })
    const big = await h.deliver(linkId, secret, padded(HOOK_BODY_MAX_BYTES + 10))
    expect(big.status).toBe(413)
    expect(await events()).toHaveLength(0)

    const fine = await h.deliver(linkId, secret, padded(600 * 1024))
    expect(fine.status).toBe(202)
    expect(await events()).toHaveLength(1)
  })

  it('refuse un corps qui n est pas du JSON une fois le secret reconnu', async () => {
    await arrange()
    const response = await request(h.context.server())
      .post(`/hooks/gitlab/${linkId}`)
      .set('X-Gitlab-Token', secret)
      .set('Content-Type', 'text/plain')
      .send('pas du json')

    expect(response.status).toBe(400)
    expect(await events()).toHaveLength(0)
  })

  it('exempte de la garde CSRF le seul préfixe /hooks, pas le reste de l API', async () => {
    await arrange()
    const hook = await request(h.context.server()).post(`/hooks/gitlab/${UNKNOWN}`).send({})
    expect(hook.status).toBe(404)

    const api = await request(h.context.server())
      .post(`${h.world.base}/gitlab/links`)
      .set('Cookie', h.world.admin.cookie)
      .send({})
    expect(api.status).toBe(403)
  })

  it('limite le débit par lien : 429 au-delà', async () => {
    await arrange()
    const real = RateLimitService.prototype.allow
    vi.spyOn(RateLimitService.prototype, 'allow').mockImplementation(function (
      this: RateLimitService,
      scope,
      ...rest
    ) {
      return scope === 'gitlab-hook' ? Promise.resolve(false) : real.call(this, scope, ...rest)
    })

    expect((await h.deliver(linkId, secret, payload())).status).toBe(429)
    expect(await events()).toHaveLength(0)
  })

  it('ne traite jamais dans la requête : le dispatcheur n est pas appelé', async () => {
    await arrange()
    const spy = vi.spyOn(EventDispatcher.prototype, 'handlePayload')
    await h.deliver(linkId, secret, payload())

    expect(spy).not.toHaveBeenCalled()
    expect((h.worker as unknown as { timer: unknown }).timer).toBeNull()
  })
})
