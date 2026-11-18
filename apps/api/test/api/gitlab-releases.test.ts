import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { releasePayload, sha, tagPayload } from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

describe('GitLab : synchronisation des versions', () => {
  let h: GitlabHarness
  let linkId: string
  let secret: string
  let deliveries = 0

  beforeAll(async () => {
    h = await startGitlabHarness('GLR')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const arrange = async (options: Record<string, unknown> = {}): Promise<void> => {
    ;({ id: linkId, secret } = await h.link((await h.connect()).id, options))
  }
  const version = async (name: string): Promise<{ id: string }> =>
    (await send(h.context, h.world.lead, 'post', `${h.world.base}/versions`, { name })).body
  const stateOf = async (id: string): Promise<{ state: string; releaseDate: string | null }> =>
    (await send(h.context, h.world.viewer, 'get', `${h.world.base}/versions`)).body.versions.find(
      (entry: { id: string }) => entry.id === id,
    )
  const feed = async (payload: unknown): Promise<void> => {
    deliveries += 1
    await h.deliver(linkId, secret, payload, { 'Idempotency-Key': `r-${deliveries}` })
    await h.worker.drain()
  }
  const addTag = (name: string): void => {
    h.gitlabProject.tags.push({
      name,
      target: sha(7),
      created_at: '2026-03-03T08:00:00.000Z',
      release: null,
    })
  }

  it('ne livre rien par défaut : la synchronisation est désactivée sur un lien neuf', async () => {
    await arrange()
    const draft = await version('1.2')
    await feed(releasePayload(h.gitlabProject, { tag: 'v1.2' }))

    expect((await stateOf(draft.id)).state).toBe('unreleased')
  })

  it('livre la version du même nom, avec ou sans v, en gardant les tickets non terminés', async () => {
    await arrange({ syncReleasesIn: true })
    const bare = await version('1.2')
    const prefixed = await version('v1.3')
    const other = await version('2.0')
    const created = await createIssue(h.context, h.world, h.world.member, {
      title: 'Pas fini',
      fixVersionId: bare.id,
    })
    expect(created.status).toBe(201)

    await feed(releasePayload(h.gitlabProject, { tag: 'v1.2' }))
    await feed(tagPayload(h.gitlabProject, { tag: '1.3' }))
    await feed(releasePayload(h.gitlabProject, { tag: 'v9.9' }))

    expect(await stateOf(bare.id)).toMatchObject({ state: 'released', releaseDate: '2026-03-03' })
    expect((await stateOf(prefixed.id)).state).toBe('released')
    expect((await stateOf(other.id)).state).toBe('unreleased')
    const issue = (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/1`)).body
    expect(issue.fixVersion).toMatchObject({ id: bare.id, state: 'released' })
    const audit = await h.context.prisma.auditEvent.findFirstOrThrow({
      where: { action: 'version.release', targetId: bare.id },
    })
    expect(audit.actorId).toBeNull()
    // Une publication rejouée sur une version déjà livrée est sans effet et sans erreur.
    await feed(releasePayload(h.gitlabProject, { tag: 'v1.2', action: 'update' }))
    expect(await h.context.prisma.gitlabEvent.count({ where: { state: 'dead' } })).toBe(0)
  })

  it('crée la publication GitLab quand on livre une version et que l étiquette existe, si le lien le demande', async () => {
    await arrange({ syncReleasesOut: true })
    addTag('v1.4')
    const draft = await version('1.4')
    const none = await version('1.5')
    const post = (id: string) =>
      send(h.context, h.world.lead, 'post', `${h.world.base}/versions/${id}/release`, {})

    expect((await post(draft.id)).status).toBe(200)
    expect(h.gitlabProject.releases).toMatchObject([{ tag_name: 'v1.4', name: '1.4' }])
    expect(h.gitlabProject.releases[0]?.description).toContain('Jalon')
    expect((await post(none.id)).status).toBe(200)
    expect(h.gitlabProject.releases).toHaveLength(1)
  })

  it('dit à qui gère les versions si la livraison sera publiée sur GitLab, sans rien révéler du lien', async () => {
    await arrange()
    const draft = await version('2.0')
    const summary = async (): Promise<Record<string, unknown>> =>
      (await send(h.context, h.world.lead, 'get', `${h.world.base}/versions/${draft.id}/summary`))
        .body

    expect((await summary())['gitlabReleaseSync']).toBe(false)
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      syncReleasesOut: true,
    })
    const open = await summary()
    expect(open['gitlabReleaseSync']).toBe(true)
    expect(Object.keys(open).sort()).toEqual(['gitlabReleaseSync', 'groups', 'version'])
    expect(JSON.stringify(open)).not.toMatch(/group\/app|baseUrl|connection/)
    const links = await send(h.context, h.world.lead, 'get', `${h.world.base}/gitlab/links`)
    expect(links.status).toBe(403)

    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: false,
    })
    expect((await summary())['gitlabReleaseSync']).toBe(false)
  })

  it('ne crée rien sans la demande du lien, ne duplique pas une publication et n échoue jamais la livraison', async () => {
    await arrange()
    addTag('v1.4')
    const first = await version('1.4')
    await send(h.context, h.world.lead, 'post', `${h.world.base}/versions/${first.id}/release`, {})
    expect(h.gitlabProject.releases).toHaveLength(0)

    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      syncReleasesOut: true,
    })
    addTag('v1.6')
    h.gitlabProject.releases.push({
      tag_name: 'v1.6',
      name: 'déjà',
      released_at: 'x',
      description: '',
    })
    const existing = await version('1.6')
    expect(
      (
        await send(
          h.context,
          h.world.lead,
          'post',
          `${h.world.base}/versions/${existing.id}/release`,
          {},
        )
      ).status,
    ).toBe(200)
    expect(h.gitlabProject.releases).toHaveLength(1)

    addTag('v1.7')
    h.fake.failAlways.set('POST /api/v4/projects/7/releases', 500)
    const broken = await version('1.7')
    const done = await send(
      h.context,
      h.world.lead,
      'post',
      `${h.world.base}/versions/${broken.id}/release`,
      {},
    )
    expect(done.status).toBe(200)
    expect(done.body.state).toBe('released')
  })
})
