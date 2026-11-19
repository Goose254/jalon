import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { pushPayload, sha } from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

describe('GitLab : lien sans webhook (synchronisation manuelle)', () => {
  let h: GitlabHarness
  let connectionId: string
  let linkId: string
  let restore: (() => void) | null = null

  beforeAll(async () => {
    h = await startGitlabHarness('GLM')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    restore?.()
    restore = null
    await h.clean()
  })

  const gitlab = (suffix = ''): string => `${h.world.base}/gitlab${suffix}`
  const asAdmin = (method: 'get' | 'post' | 'patch' | 'delete', path: string, body?: object) =>
    send(h.context, h.world.admin, method, path, body)
  const arrange = async (options: Record<string, unknown> = {}): Promise<void> => {
    connectionId = (await h.connect()).id
    ;({ id: linkId } = await h.link(connectionId, { webhook: false, ...options }))
  }
  const minutesAgo = (minutes: number): string =>
    new Date(Date.now() - minutes * 60_000).toISOString()
  const hookCalls = () => h.fake.requests.filter((seen) => seen.path.includes('/hooks'))
  const development = async () =>
    (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/1/development`)).body

  it('relie sans rien enregistrer sur GitLab : ni webhook, ni secret, et le dit', async () => {
    connectionId = (await h.connect()).id
    const created = await asAdmin('post', gitlab('/links'), {
      connectionId,
      project: 'group/app',
      webhook: false,
    })

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ webhook: false, enabled: true })
    expect(hookCalls()).toHaveLength(0)
    const row = await h.context.prisma.gitlabLink.findUniqueOrThrow({
      where: { id: created.body.id as string },
    })
    expect(row.hookId).toBeNull()
    expect(row.hookSecretSealed).toBeNull()
    const listed = await asAdmin('get', gitlab('/links'))
    expect(listed.body.links[0]).toMatchObject({ webhook: false })
    const audit = await h.context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'gitlab.link_created', targetId: created.body.id as string },
    })
    expect(audit.data).toMatchObject({ webhook: false })
  })

  it('porte un état de santé à part, sans erreur, et garde les vrais incidents', async () => {
    await arrange()
    const health = async (): Promise<string> =>
      (await asAdmin('get', gitlab(`/links/${linkId}/health`))).body.state as string

    expect(await health()).toBe('no_webhook')
    h.fake.failAlways.set('GET /api/v4/projects/7', 401)
    expect(await health()).toBe('token_rejected')
    h.fake.failAlways.set('GET /api/v4/projects/7', 404)
    expect(await health()).toBe('project_missing')
    expect(hookCalls()).toHaveLength(0)
  })

  it('n accepte aucun événement : le récepteur répond son 404 habituel, avec ou sans secret', async () => {
    await arrange()
    const payload = pushPayload(h.gitlabProject, { branch: 'glm-1-x' })

    for (const secret of ['x', 'secret-quelconque']) {
      expect((await h.deliver(linkId, secret, payload)).status).toBe(404)
    }
    const bare = await h.deliver(linkId, '', payload).unset('X-Gitlab-Token')
    expect(bare.status).toBe(404)
    expect(await h.context.prisma.gitlabEvent.count({ where: { linkId } })).toBe(0)
  })

  it('nourrit le panneau de développement par la resynchronisation : branches, demandes ouvertes et leurs commits', async () => {
    await arrange()
    await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })
    h.gitlabProject.branches.set('glm-1-fix', {
      name: 'glm-1-fix',
      web_url: 'x',
      commit: { id: sha(1) },
    })
    h.gitlabProject.branches.set('autre-projet-7-fix', {
      name: 'autre-projet-7-fix',
      web_url: 'x',
      commit: { id: sha(2) },
    })
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 4,
      title: 'Corriger',
      source_branch: 'glm-1-fix',
      updated_at: minutesAgo(5),
    })
    h.gitlabProject.mergeRequestCommits.set(4, [
      {
        id: sha(11),
        title: 'GLM-1 corrige le calcul',
        message: 'GLM-1 corrige le calcul\n\ndétail',
        author_name: 'Alex Garcia',
        committed_date: minutesAgo(6),
        web_url: `${h.gitlabProject.web_url}/-/commit/${sha(11)}`,
      },
      {
        id: sha(12),
        title: 'sans clé',
        message: 'sans clé',
        author_name: 'Alex Garcia',
        committed_date: minutesAgo(7),
        web_url: `${h.gitlabProject.web_url}/-/commit/${sha(12)}`,
      },
    ])

    const result = await asAdmin('post', gitlab(`/links/${linkId}/reconcile`))

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ mergeRequests: 1, tags: 0, branches: 1, commits: 2 })
    const view = await development()
    expect(view.branches).toMatchObject([
      {
        name: 'glm-1-fix',
        repository: 'group/app',
        deleted: false,
        lastPushCommits: null,
        webUrl: `${h.gitlabProject.web_url}/-/tree/glm-1-fix`,
      },
    ])
    expect(view.mergeRequests).toMatchObject([{ iid: 4, state: 'opened' }])
    // Les deux commits sont sur une branche qui cite le ticket, comme pour un envoi reçu par webhook.
    expect(view.commits.map((commit: { sha: string }) => commit.sha)).toEqual([sha(11), sha(12)])
    const branchRequest = h.fake.requests.find((seen) => seen.path.endsWith('/repository/branches'))
    expect(branchRequest?.query.get('regex')).toBe('(?i).*GLM-[0-9].*')
  })

  it('la resynchronisation applique les règles « fusionnée » et jamais « ouverte »', async () => {
    await arrange()
    await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })
    await createIssue(h.context, h.world, h.world.member, { title: 'Second' })
    for (const [trigger, status] of [
      ['merge_request_opened', 'En cours'],
      ['merge_request_merged', 'Terminé'],
    ] as const) {
      await asAdmin('post', gitlab('/automations'), {
        linkId,
        trigger,
        targetStatusId: h.world.statuses[status],
      })
    }
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 1,
      title: 'GLM-1 ouverte',
      source_branch: 'glm-1-a',
      updated_at: minutesAgo(5),
    })
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 2,
      title: 'GLM-2 fusionnée',
      source_branch: 'glm-2-a',
      state: 'merged',
      merged_at: minutesAgo(4),
      updated_at: minutesAgo(4),
      merge_user: { id: 2 },
    })

    await asAdmin('post', gitlab(`/links/${linkId}/reconcile`))

    const statusOf = async (number: number): Promise<string> =>
      (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/${number}`)).body.status
        .name as string
    const first = await statusOf(1)
    expect(first).not.toBe('En cours')
    expect(first).not.toBe('Terminé')
    expect(await statusOf(2)).toBe('Terminé')
  })

  it('crée une branche et une demande de fusion depuis le ticket, et livre la publication sortante', async () => {
    await arrange({ syncReleasesOut: true })
    await createIssue(h.context, h.world, h.world.member, { title: 'Corriger la page' })
    const dev = (suffix: string) => `${h.world.base}/issues/1/development${suffix}`

    const branch = await send(h.context, h.world.member, 'post', dev('/branches'), {})
    expect(branch.status).toBe(201)
    const created = await send(h.context, h.world.member, 'post', dev('/merge-requests'), {
      sourceBranch: branch.body.branch.name,
    })
    expect(created.status).toBe(201)
    expect(created.body.mergeRequest).toMatchObject({ iid: 1, repository: 'group/app' })

    h.gitlabProject.tags.push({
      name: 'v1.4',
      target: sha(7),
      created_at: minutesAgo(30),
      release: null,
    })
    const version = (
      await send(h.context, h.world.lead, 'post', `${h.world.base}/versions`, { name: '1.4' })
    ).body
    const released = await send(
      h.context,
      h.world.lead,
      'post',
      `${h.world.base}/versions/${version.id}/release`,
      {},
    )
    expect(released.status).toBe(200)
    expect(h.gitlabProject.releases).toMatchObject([{ tag_name: 'v1.4' }])
    expect(hookCalls()).toHaveLength(0)
  })

  it('se délie sans appeler GitLab pour un webhook qui n existe pas', async () => {
    await arrange()
    h.fake.requests.length = 0
    const removed = await asAdmin('delete', gitlab(`/links/${linkId}`))

    expect(removed.body).toEqual({ hookRemoved: true })
    expect(h.fake.requests.filter((seen) => seen.method === 'DELETE')).toHaveLength(0)
  })

  describe('activation du webhook', () => {
    const register = () => asAdmin('post', gitlab(`/links/${linkId}/register-webhook`))
    const rowOf = () => h.context.prisma.gitlabLink.findUniqueOrThrow({ where: { id: linkId } })

    it('enregistre le webhook et fait recevoir les événements', async () => {
      await arrange()
      const upgraded = await register()

      expect(upgraded.status).toBe(200)
      expect(upgraded.body).toMatchObject({ id: linkId, webhook: true })
      const [hook] = h.gitlabProject.hooks
      expect(hook?.url).toBe(`https://jalon.example.com/hooks/gitlab/${linkId}`)
      const row = await rowOf()
      expect(row.hookId).toBe(hook?.id)
      expect(row.hookSecretSealed).not.toBeNull()
      expect(JSON.stringify(upgraded.body)).not.toContain(hook?.token ?? 'x')
      expect((await asAdmin('get', gitlab(`/links/${linkId}/health`))).body.state).toBe('ok')
      const delivered = await h.deliver(
        linkId,
        hook?.token ?? '',
        pushPayload(h.gitlabProject, { branch: 'glm-1-x' }),
      )
      expect(delivered.status).toBe(202)
      const audit = await h.context.prisma.auditEvent.findMany({
        where: { action: 'gitlab.webhook_registered', targetId: linkId },
      })
      expect(audit).toHaveLength(1)
      expect(JSON.stringify(audit)).not.toContain(hook?.token ?? 'x')
    })

    it('refuse un lien qui a déjà son webhook et un lien inconnu', async () => {
      await arrange()
      await register()

      expect((await register()).body).toMatchObject({ statusCode: 409, reason: 'webhook_exists' })
      expect(h.gitlabProject.hooks).toHaveLength(1)
      const unknown = '00000000-0000-7000-8000-000000000009'
      expect((await asAdmin('post', gitlab(`/links/${unknown}/register-webhook`))).status).toBe(404)
    })

    it.each([401, 403])('dit pourquoi sur un %i, et le lien reste sans webhook', async (status) => {
      await arrange()
      h.fake.failAlways.set('POST /api/v4/projects/7/hooks', status)

      expect((await register()).body).toMatchObject({ statusCode: 409, reason: 'hook_forbidden' })
      expect((await rowOf()).hookSecretSealed).toBeNull()
    })

    it('dit que GitLab a refusé l adresse, avec la classe et l origine', async () => {
      await arrange()
      h.fake.blocksLocalWebhooks = true
      restore = h.useOrigin('http://10.0.0.5:5180')

      expect((await register()).body).toMatchObject({
        reason: 'hook_url_rejected',
        cause: 'local_address',
        origin: 'http://10.0.0.5:5180',
      })
      expect((await rowOf()).hookId).toBeNull()
      expect(h.gitlabProject.hooks).toHaveLength(0)
    })

    it('refuse avant d appeler GitLab quand l origine de l application est locale', async () => {
      await arrange()
      restore = h.useOrigin('http://localhost:5180')
      h.fake.requests.length = 0

      expect((await register()).body).toMatchObject({
        reason: 'app_origin_unreachable',
        origin: 'http://localhost:5180',
      })
      expect(h.fake.requests).toHaveLength(0)
    })
  })
})
