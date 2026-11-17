import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { SecretBoxService } from '../../src/crypto/secret-box.service.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { TEST_APP_ORIGIN } from '../support/test-env.js'

describe('GitLab : liens de projet et webhook', () => {
  let h: GitlabHarness
  let connectionId: string

  beforeAll(async () => {
    h = await startGitlabHarness('GLL')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const links = (suffix = ''): string => `${h.world.base}/gitlab/links${suffix}`
  const asAdmin = (method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) =>
    send(h.context, h.world.admin, method, path, body)

  it('relie un projet GitLab : enregistre le webhook avec un secret propre, chiffré, et les bons événements', async () => {
    connectionId = (await h.connect()).id
    const created = await asAdmin('post', links(), { connectionId, project: 'group/app' })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({
      connection: { id: connectionId },
      gitlabProject: { id: 7, path: 'group/app', name: 'app' },
      defaultBranch: 'main',
      enabled: true,
      syncReleasesIn: false,
      syncReleasesOut: false,
    })
    const [hook] = h.gitlabProject.hooks
    expect(hook?.url).toBe(`${TEST_APP_ORIGIN}/hooks/gitlab/${created.body.id as string}`)
    const request = h.fake.requests.find(
      (seen) => seen.method === 'POST' && seen.path.endsWith('/hooks'),
    )
    expect(request?.body).toMatchObject({
      push_events: true,
      merge_requests_events: true,
      pipeline_events: true,
      tag_push_events: true,
      releases_events: true,
      issues_events: false,
    })
    const row = await h.context.prisma.gitlabLink.findUniqueOrThrow({
      where: { id: created.body.id as string },
    })
    expect(row.hookSecretSealed).not.toContain(hook?.token ?? 'x')
    expect(h.context.app.get(SecretBoxService).open(row.hookSecretSealed)).toBe(hook?.token)
    expect(JSON.stringify(created.body)).not.toContain(hook?.token ?? 'x')
    expect(row.hookId).toBe(hook?.id)
  })

  it('accepte l identifiant numérique du projet et refuse un doublon, un projet inconnu et une connexion inconnue', async () => {
    connectionId = (await h.connect()).id

    expect((await asAdmin('post', links(), { connectionId, project: '7' })).status).toBe(201)
    expect(
      (await asAdmin('post', links(), { connectionId, project: 'group/app' })).body,
    ).toMatchObject({
      statusCode: 409,
      reason: 'gitlab_link_exists',
    })
    expect(h.gitlabProject.hooks).toHaveLength(1)
    expect(
      (await asAdmin('post', links(), { connectionId, project: 'group/missing' })).body,
    ).toMatchObject({
      statusCode: 409,
      reason: 'gitlab_project_not_found',
    })
    const unknown = '00000000-0000-7000-8000-000000000009'
    expect((await asAdmin('post', links(), { connectionId: unknown, project: '7' })).status).toBe(
      404,
    )
  })

  it('ne crée pas le lien quand GitLab refuse le webhook, et dit pourquoi par un code', async () => {
    connectionId = (await h.connect()).id
    h.fake.failAlways.set('POST /api/v4/projects/7/hooks', 403)
    const refused = await asAdmin('post', links(), { connectionId, project: 'group/app' })

    expect(refused.body).toMatchObject({ statusCode: 409, reason: 'hook_refused' })
    expect(
      await h.context.prisma.gitlabLink.count({ where: { projectId: h.world.projectId } }),
    ).toBe(0)
  })

  it('délie : retire le webhook de GitLab, le lien et son historique', async () => {
    connectionId = (await h.connect()).id
    const { id } = await h.link(connectionId)
    const removed = await asAdmin('delete', links(`/${id}`))

    expect(removed.body).toEqual({ hookRemoved: true })
    expect(h.gitlabProject.hooks).toHaveLength(0)
    expect(await h.context.prisma.gitlabLink.count({ where: { id } })).toBe(0)
  })

  it('délie quand même si GitLab ne répond pas, et le dit', async () => {
    connectionId = (await h.connect()).id
    const { id } = await h.link(connectionId)
    h.fake.failAlways.set(`DELETE /api/v4/projects/7/hooks/${h.gitlabProject.hooks[0]?.id}`, 500)
    const removed = await asAdmin('delete', links(`/${id}`))

    expect(removed.body).toEqual({ hookRemoved: false })
    expect(await h.context.prisma.gitlabLink.count({ where: { id } })).toBe(0)
  })

  it('désactive et réactive un lien, et règle la synchronisation des versions', async () => {
    connectionId = (await h.connect()).id
    const { id } = await h.link(connectionId)
    const off = await asAdmin('patch', links(`/${id}`), { enabled: false, syncReleasesIn: true })

    expect(off.body).toMatchObject({ enabled: false, syncReleasesIn: true, syncReleasesOut: false })
    expect(h.gitlabProject.hooks).toHaveLength(1)
    expect((await asAdmin('patch', links(`/${id}`), { enabled: true })).body.enabled).toBe(true)
  })

  it('dit l état du webhook : sain, désactivé, retiré, jeton refusé, projet disparu', async () => {
    connectionId = (await h.connect()).id
    const { id } = await h.link(connectionId)
    const health = async (): Promise<string> =>
      (await asAdmin('get', links(`/${id}/health`))).body.state as string
    const hook = h.gitlabProject.hooks[0]
    if (hook === undefined) {
      throw new Error('webhook absent')
    }

    expect(await health()).toBe('ok')
    hook.alert_status = 'disabled'
    expect(await health()).toBe('hook_disabled')
    hook.alert_status = 'executable'
    hook.url = 'https://elsewhere.example.com/hook'
    expect(await health()).toBe('hook_url_changed')
    h.gitlabProject.hooks.length = 0
    expect(await health()).toBe('hook_missing')
    h.fake.failAlways.set('GET /api/v4/projects/7', 401)
    expect(await health()).toBe('token_rejected')
    h.fake.failAlways.set('GET /api/v4/projects/7', 404)
    expect(await health()).toBe('project_missing')
    h.fake.failAlways.set('GET /api/v4/projects/7', 502)
    expect(await health()).toBe('unreachable')
  })

  it('rafraîchit le nom et le chemin affichés, et consigne les actions sans secret', async () => {
    connectionId = (await h.connect()).id
    const { id, secret } = await h.link(connectionId)
    h.gitlabProject.path_with_namespace = 'group/renamed'
    await asAdmin('get', links(`/${id}/health`))
    const listed = await asAdmin('get', links())

    expect(listed.body.links[0].gitlabProject.path).toBe('group/renamed')
    await asAdmin('delete', links(`/${id}`))
    const audit = await h.context.prisma.auditEvent.findMany({
      where: { action: { startsWith: 'gitlab.link_' } },
    })
    expect(audit.map((event) => event.action)).toEqual(
      expect.arrayContaining(['gitlab.link_created', 'gitlab.link_removed']),
    )
    expect(JSON.stringify(audit)).not.toContain(secret)
  })

  it('propose les connexions sans jeton ni robot aux gestionnaires du projet', async () => {
    connectionId = (await h.connect()).id
    const choices = await asAdmin('get', `${h.world.base}/gitlab/connections`)

    expect(choices.body.connections).toEqual([
      { id: connectionId, name: 'suite-gitlab', baseUrl: h.fake.origin },
    ])
  })
})
