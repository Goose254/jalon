import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { GitlabRequestError, GitlabShapeError } from '../../src/gitlab/client/gitlab-errors.js'
import { EventDispatcher } from '../../src/gitlab/events/event-dispatcher.service.js'
import { LinkRepo } from '../../src/gitlab/links/link.repo.js'
import { EventWorker, backoffMs } from '../../src/gitlab/queue/event-worker.service.js'
import { EventRepo } from '../../src/gitlab/queue/event.repo.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'

const UNKNOWN = '00000000-0000-7000-8000-000000000009'
const SECRET_TEXT = 'contenu-confidentiel-de-la-charge'

describe('GitLab : file des événements', () => {
  let h: GitlabHarness
  let linkId: string
  let events: EventRepo

  beforeAll(async () => {
    h = await startGitlabHarness('GLQ')
    events = h.context.app.get(EventRepo)
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await h.clean()
  })

  const arrange = async (): Promise<void> => {
    linkId = (await h.link((await h.connect()).id)).id
  }
  const add = (n: number, link = linkId, extra: Record<string, unknown> = {}) =>
    events.insert({
      linkId: link,
      deliveryId: `d-${link}-${n}`,
      kind: 'push',
      payload: { object_kind: 'push', n, secret: SECRET_TEXT, ...extra },
    })
  const row = (n: number, link = linkId) =>
    h.context.prisma.gitlabEvent.findUniqueOrThrow({
      where: { linkId_deliveryId: { linkId: link, deliveryId: `d-${link}-${n}` } },
    })
  const handled: number[] = []
  const spyHandle = (fail: (n: number) => Error | null = () => null) =>
    vi
      .spyOn(EventDispatcher.prototype, 'handlePayload')
      .mockImplementation((_link, _kind, payload) => {
        const n = (payload as { n: number }).n
        const error = fail(n)
        if (error !== null) {
          return Promise.reject(error)
        }
        handled.push(n)

        return Promise.resolve('handled')
      })

  afterEach(() => {
    handled.length = 0
  })

  it('traite les événements d un lien dans l ordre de réception', async () => {
    await arrange()
    spyHandle()
    for (const n of [1, 2, 3]) {
      await add(n)
    }

    expect(await h.worker.drain()).toBe(3)
    expect(handled).toEqual([1, 2, 3])
    expect((await row(2)).state).toBe('done')
  })

  it('retient les suivants tant qu un événement attend son prochain essai, puis réessaie avec un délai croissant', async () => {
    await arrange()
    spyHandle((n) => (n === 1 ? new GitlabRequestError(0, 'GET /x') : null))
    await add(1)
    await add(2)
    const now = new Date()

    expect(await h.worker.drain(10, now)).toBe(1)
    const failed = await row(1)
    expect(failed).toMatchObject({ state: 'pending', attempts: 1, lastError: 'gitlab_unreachable' })
    expect(failed.nextAttemptAt.getTime()).toBe(now.getTime() + backoffMs(1))
    expect(backoffMs(2)).toBe(2 * backoffMs(1))
    expect(handled).toEqual([])

    vi.restoreAllMocks()
    spyHandle()
    expect(await h.worker.drain(10, new Date(now.getTime() + backoffMs(1) + 1))).toBe(2)
    expect(handled).toEqual([1, 2])
  })

  it('abandonne après le maximum d essais avec un code court, jamais le contenu de la charge', async () => {
    await arrange()
    spyHandle(() => new GitlabRequestError(500, 'GET /x'))
    await add(1)
    let now = new Date()
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      await h.worker.runOnce(now)
      now = new Date(now.getTime() + 2 * 60 * 60_000)
    }

    const dead = await row(1)
    expect(dead).toMatchObject({ state: 'dead', attempts: 6, lastError: 'gitlab_server_error' })
    expect(JSON.stringify(dead.lastError)).not.toContain(SECRET_TEXT)
    expect(await h.worker.runOnce(now)).toBe(false)
  })

  it('abandonne tout de suite une charge dont la forme est inattendue, et ne bloque pas les suivants', async () => {
    await arrange()
    spyHandle((n) => (n === 1 ? new GitlabShapeError('webhook push', ['ref']) : null))
    await add(1)
    await add(2)
    await h.worker.drain()

    expect(await row(1)).toMatchObject({ state: 'dead', attempts: 1, lastError: 'shape' })
    expect(handled).toEqual([2])
  })

  it('prend les lignes verrouillées par un autre worker sans les attendre ni les prendre deux fois', async () => {
    await arrange()
    const second = await h.context.prisma.gitlabLink.create({
      data: {
        projectId: h.world.projectId,
        connectionId: (await h.context.prisma.gitlabConnection.findFirstOrThrow()).id,
        gitlabProjectId: 8,
        path: 'group/other',
        name: 'other',
        webUrl: `${h.fake.origin}/group/other`,
        hookSecretSealed: 'x',
      },
    })
    await add(1)
    await add(1, second.id)

    const [a, b] = await Promise.all([events.claim(new Date()), events.claim(new Date())])

    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    expect(a?.id).not.toBe(b?.id)
    expect(await events.claim(new Date())).toBeNull()
  })

  it('reprend un événement pris par un worker arrêté en route', async () => {
    await arrange()
    await add(1)
    const claimed = await events.claim(new Date())
    expect(claimed?.attempts).toBe(1)
    expect(await events.claim(new Date())).toBeNull()

    expect(await events.releaseStale(new Date(Date.now() + 60_000))).toBe(1)
    expect((await events.claim(new Date()))?.id).toBe(claimed?.id)
  })

  it('démarre avec l application hors test et s arrête proprement, sans minuterie restante', async () => {
    const worker = new EventWorker(
      events,
      h.context.app.get(LinkRepo),
      h.context.app.get(EventDispatcher),
      { NODE_ENV: 'production' } as never,
    )

    worker.onApplicationBootstrap()
    expect((worker as unknown as { timer: unknown }).timer).not.toBeNull()
    await worker.onApplicationShutdown()
    expect((worker as unknown as { timer: unknown }).timer).toBeNull()
    expect((h.worker as unknown as { timer: unknown }).timer).toBeNull()
  })

  it('liste les événements abandonnés sans leur charge et en rejoue un, avec trace', async () => {
    await arrange()
    spyHandle(() => new GitlabShapeError('webhook push', ['ref']))
    await add(1)
    await h.worker.drain()
    const dead = await send(h.context, h.world.admin, 'get', `${h.world.base}/gitlab/events/dead`)

    expect(dead.body.events).toHaveLength(1)
    const [event] = dead.body.events as Record<string, unknown>[]
    expect(event).toMatchObject({
      kind: 'push',
      error: 'shape',
      attempts: 1,
      repository: 'group/app',
    })
    expect(Object.keys(event ?? {}).sort()).toEqual(
      ['attempts', 'error', 'id', 'kind', 'linkId', 'receivedAt', 'repository'].sort(),
    )
    expect(JSON.stringify(dead.body)).not.toContain(SECRET_TEXT)

    const path = `${h.world.base}/gitlab/events/${event?.['id'] as string}/replay`
    const replayed = await send(h.context, h.world.admin, 'post', path)
    expect(replayed.body).toEqual({ id: event?.['id'], state: 'pending' })
    expect(await row(1)).toMatchObject({ state: 'pending', attempts: 0, lastError: null })
    expect((await send(h.context, h.world.admin, 'post', path)).body).toMatchObject({
      statusCode: 409,
      reason: 'event_not_dead',
    })
    expect(
      (
        await send(
          h.context,
          h.world.admin,
          'post',
          `${h.world.base}/gitlab/events/${UNKNOWN}/replay`,
        )
      ).status,
    ).toBe(404)
    const audit = await h.context.prisma.auditEvent.findMany({
      where: { action: 'gitlab.event_replay', targetId: event?.['id'] as string },
    })
    expect(audit).toHaveLength(1)
  })

  it('réserve la liste et le rejeu aux gestionnaires des réglages du projet', async () => {
    await arrange()

    expect(
      (await send(h.context, h.world.lead, 'get', `${h.world.base}/gitlab/events/dead`)).status,
    ).toBe(403)
    expect(
      (await send(h.context, h.world.outsider, 'get', `${h.world.base}/gitlab/events/dead`)).status,
    ).toBe(404)
  })
})
