import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { FAKE_BOT } from '../support/fake-gitlab/fake-gitlab.js'
import { sha } from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

describe('GitLab : réconciliation d un lien', () => {
  let h: GitlabHarness
  let linkId: string

  beforeAll(async () => {
    h = await startGitlabHarness('GLN')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const arrange = async (options: Record<string, unknown> = {}): Promise<void> => {
    ;({ id: linkId } = await h.link((await h.connect()).id, options))
    await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })
  }
  const reconcile = () =>
    send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/links/${linkId}/reconcile`)
  const minutesAgo = (minutes: number): string =>
    new Date(Date.now() - minutes * 60_000).toISOString()
  const statusOf = async (): Promise<string> =>
    (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/1`)).body.status
      .name as string

  it('rattrape une demande fusionnée et une étiquette perdues, par les mêmes gestionnaires que les webhooks', async () => {
    await arrange({ syncReleasesIn: true })
    await send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/automations`, {
      linkId,
      trigger: 'merge_request_merged',
      targetStatusId: h.world.statuses['Terminé'],
    })
    const draft = (
      await send(h.context, h.world.lead, 'post', `${h.world.base}/versions`, { name: '3.0' })
    ).body
    h.gitlabProject.branches.set('gln-1-fix', {
      name: 'gln-1-fix',
      web_url: 'x',
      commit: { id: sha(1) },
    })
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 1,
      title: 'GLN-1 Corriger',
      state: 'merged',
      source_branch: 'gln-1-fix',
      merged_at: minutesAgo(5),
      updated_at: minutesAgo(5),
      merge_user: { id: 2 },
    })
    h.gitlabProject.tags.push({
      name: 'v3.0',
      target: sha(9),
      created_at: minutesAgo(3),
      release: null,
    })

    const result = await reconcile()

    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ mergeRequests: 1, tags: 1 })
    expect(await statusOf()).toBe('Terminé')
    const view = await send(
      h.context,
      h.world.viewer,
      'get',
      `${h.world.base}/issues/1/development`,
    )
    expect(view.body.mergeRequests).toMatchObject([{ iid: 1, state: 'merged' }])
    const versions = (await send(h.context, h.world.viewer, 'get', `${h.world.base}/versions`)).body
      .versions
    expect(versions.find((entry: { id: string }) => entry.id === draft.id).state).toBe('released')
    const link = await h.context.prisma.gitlabLink.findUniqueOrThrow({ where: { id: linkId } })
    expect(link.reconciledAt).not.toBeNull()
  })

  it('reprend à la date du lien, relit toutes les pages, et ne rejoue pas ce qui n a pas changé depuis', async () => {
    await arrange()
    for (let iid = 1; iid <= 120; iid += 1) {
      h.fake.addMergeRequest(h.gitlabProject, {
        iid,
        title: `GLN-1 demande ${iid}`,
        updated_at: minutesAgo(10),
      })
    }

    expect((await reconcile()).body.mergeRequests).toBe(120)
    expect(await h.context.prisma.gitlabMergeRequest.count()).toBe(120)
    h.fake.requests.length = 0
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 121,
      title: 'GLN-1 nouvelle',
      updated_at: new Date().toISOString(),
    })

    expect((await reconcile()).body.mergeRequests).toBe(1)
    const asked = h.fake.requests.find((seen) => seen.path.endsWith('/merge_requests'))
    const since = new Date(asked?.query.get('updated_after') ?? 0).getTime()
    expect(since).toBeGreaterThan(Date.now() - 5 * 60_000)
  })

  it('n applique pas de règle pour une demande fusionnée par le robot, ni pour une demande seulement ouverte', async () => {
    await arrange()
    await send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/automations`, {
      linkId,
      trigger: 'merge_request_opened',
      targetStatusId: h.world.statuses['En cours'],
    })
    await send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/automations`, {
      linkId,
      trigger: 'merge_request_merged',
      targetStatusId: h.world.statuses['Terminé'],
    })
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 1,
      title: 'GLN-1 ouverte',
      updated_at: minutesAgo(5),
    })
    h.fake.addMergeRequest(h.gitlabProject, {
      iid: 2,
      title: 'GLN-1 fusionnée par le robot',
      state: 'merged',
      merge_user: { id: FAKE_BOT.id },
      updated_at: minutesAgo(4),
    })

    await reconcile()

    expect(await statusOf()).toBe('À faire')
    expect(await h.context.prisma.gitlabMergeRequest.count()).toBe(2)
  })

  it('est limitée en débit, refuse un lien désactivé et reste réservée aux gestionnaires du projet', async () => {
    await arrange()
    for (let call = 0; call < 3; call += 1) {
      expect((await reconcile()).status).toBe(200)
    }
    expect((await reconcile()).status).toBe(429)

    await h.resetLimitsForTest()
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: false,
    })
    expect((await reconcile()).body).toMatchObject({ statusCode: 409, reason: 'link_disabled' })
    const path = `${h.world.base}/gitlab/links/${linkId}/reconcile`
    expect((await send(h.context, h.world.lead, 'post', path)).status).toBe(403)
    expect((await send(h.context, h.world.outsider, 'post', path)).status).toBe(404)
  })

  it('traduit un échec de GitLab en 502 sans avancer la date du lien', async () => {
    await arrange()
    h.fake.failAlways.set('GET /api/v4/projects/7/merge_requests', 500)

    expect((await reconcile()).body).toMatchObject({
      statusCode: 502,
      reason: 'gitlab_unreachable',
    })
    const link = await h.context.prisma.gitlabLink.findUniqueOrThrow({ where: { id: linkId } })
    expect(link.reconciledAt).toBeNull()
  })
})
