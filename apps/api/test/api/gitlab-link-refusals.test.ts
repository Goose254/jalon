import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'

describe('GitLab : refus d un lien et motif de chaque refus', () => {
  let h: GitlabHarness
  let connectionId: string
  let restore: (() => void) | null = null

  beforeAll(async () => {
    h = await startGitlabHarness('GLR')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    restore?.()
    restore = null
    await h.clean()
  })

  const link = (body: object = {}) =>
    send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/links`, {
      connectionId,
      project: 'group/app',
      ...body,
    })
  const linkCount = (): Promise<number> =>
    h.context.prisma.gitlabLink.count({ where: { projectId: h.world.projectId } })
  const hookPosts = () =>
    h.fake.requests.filter((seen) => seen.method === 'POST' && seen.path.endsWith('/hooks'))

  it.each([401, 403])(
    'dit que le jeton ne peut pas gérer les webhooks sur un %i de GitLab, sans créer le lien',
    async (status) => {
      connectionId = (await h.connect()).id
      h.fake.failAlways.set('POST /api/v4/projects/7/hooks', status)
      const refused = await link()

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({ statusCode: 409, reason: 'hook_forbidden' })
      expect(JSON.stringify(refused.body)).not.toMatch(/Forbidden|Unauthorized/)
      expect(await linkCount()).toBe(0)
    },
  )

  it('dit que GitLab a refusé l adresse, avec la classe du refus et l origine seulement', async () => {
    connectionId = (await h.connect()).id
    h.fake.blocksLocalWebhooks = true
    restore = h.useOrigin('http://10.0.0.5:5180')
    const refused = await link()

    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({
      statusCode: 409,
      reason: 'hook_url_rejected',
      cause: 'local_address',
      origin: 'http://10.0.0.5:5180',
    })
    const text = JSON.stringify(refused.body)
    expect(text).not.toMatch(/hooks\/gitlab|blocked|not allowed/)
    expect(await linkCount()).toBe(0)
    const [sent] = hookPosts()
    expect(sent?.body?.['url']).toMatch(/^http:\/\/10\.0\.0\.5:5180\/hooks\/gitlab\//)
  })

  it('classe une adresse invalide et un refus que GitLab ne détaille pas', async () => {
    connectionId = (await h.connect()).id
    restore = h.useOrigin('ftp://files.example.com')

    expect((await link()).body).toMatchObject({
      reason: 'hook_url_rejected',
      cause: 'invalid_url',
      origin: 'ftp://files.example.com',
    })
    restore()
    restore = null
    for (const status of [400, 422]) {
      h.fake.failAlways.set('POST /api/v4/projects/7/hooks', status)

      expect((await link()).body).toMatchObject({
        reason: 'hook_url_rejected',
        cause: 'other',
        origin: 'https://jalon.example.com',
      })
    }
    expect(await linkCount()).toBe(0)
  })

  it.each([
    'http://localhost:5180',
    'http://127.0.0.1:5180',
    'http://[::1]:5180',
    'http://0.0.0.0',
  ])(
    'refuse avant d appeler GitLab quand l origine de l application est locale (%s)',
    async (origin) => {
      connectionId = (await h.connect()).id
      restore = h.useOrigin(origin)
      h.fake.requests.length = 0
      const refused = await link()

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({
        statusCode: 409,
        reason: 'app_origin_unreachable',
        origin: new URL(origin).origin,
      })
      expect(h.fake.requests).toHaveLength(0)
      expect(await linkCount()).toBe(0)
    },
  )

  it('laisse GitLab décider pour une origine sur un réseau privé', async () => {
    connectionId = (await h.connect()).id
    restore = h.useOrigin('http://192.168.1.20:5180')
    const created = await link()

    expect(created.status).toBe(201)
    expect(hookPosts()).toHaveLength(1)
  })

  it('ne refuse pas une origine locale quand le lien se passe de webhook', async () => {
    connectionId = (await h.connect()).id
    restore = h.useOrigin('http://localhost:5180')
    const created = await link({ webhook: false })

    expect(created.status).toBe(201)
    expect(hookPosts()).toHaveLength(0)
  })

  it('garde les refus existants : projet introuvable et lien déjà présent', async () => {
    connectionId = (await h.connect()).id

    expect((await link({ project: 'group/missing' })).body).toMatchObject({
      reason: 'gitlab_project_not_found',
    })
    expect((await link()).status).toBe(201)
    expect((await link()).body).toMatchObject({ reason: 'gitlab_link_exists' })
  })
})
