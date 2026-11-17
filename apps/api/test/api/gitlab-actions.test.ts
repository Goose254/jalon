import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

describe('GitLab : actions sortantes depuis un ticket', () => {
  let h: GitlabHarness
  let connectionId: string
  let linkId: string

  beforeAll(async () => {
    h = await startGitlabHarness('GLX')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const arrange = async (): Promise<void> => {
    connectionId = (await h.connect()).id
    ;({ id: linkId } = await h.link(connectionId))
    await createIssue(h.context, h.world, h.world.member, { title: 'Corriger la page Connexion' })
  }
  const dev = (suffix: string) => `${h.world.base}/issues/1/development${suffix}`
  const branch = (who = h.world.member, body: object = {}) =>
    send(h.context, who, 'post', dev('/branches'), body)
  const mergeRequest = (who = h.world.member, body: object = {}) =>
    send(h.context, who, 'post', dev('/merge-requests'), body)
  const posts = (suffix: string) =>
    h.fake.requests.filter((seen) => seen.method === 'POST' && seen.path.endsWith(suffix))

  it('crée la branche proposée à partir de la clé et du titre, depuis la branche par défaut, et la montre sur le ticket', async () => {
    await arrange()
    const created = await branch()

    expect(created.status).toBe(201)
    expect(created.body.branch).toMatchObject({
      linkId,
      repository: 'group/app',
      name: 'glx-1-corriger-la-page-connexion',
      webUrl: `${h.gitlabProject.web_url}/-/tree/glx-1-corriger-la-page-connexion`,
    })
    const [request] = posts('/repository/branches')
    expect(request?.query.get('branch')).toBe('glx-1-corriger-la-page-connexion')
    expect(request?.query.get('ref')).toBe('main')
    const view = await send(h.context, h.world.viewer, 'get', dev(''))
    expect(view.body.branches.map((entry: { name: string }) => entry.name)).toEqual([
      'glx-1-corriger-la-page-connexion',
    ])
  })

  it('crée une branche nommée depuis une référence donnée, et refuse un nom ou une référence qui ne vont pas', async () => {
    await arrange()
    h.gitlabProject.branches.set('develop', {
      name: 'develop',
      web_url: 'x',
      commit: { id: 'c'.repeat(40) },
    })
    const created = await branch(h.world.member, { name: 'feature/glx-1-page', ref: 'develop' })

    expect(created.status).toBe(201)
    expect(posts('/repository/branches')[0]?.query.get('ref')).toBe('develop')
    expect((await branch(h.world.member, { name: 'feature/glx-1-page' })).body).toMatchObject({
      statusCode: 409,
      reason: 'branch_exists',
    })
    expect(
      (await branch(h.world.member, { name: 'glx-1-autre', ref: 'absente' })).body,
    ).toMatchObject({
      statusCode: 409,
      reason: 'ref_not_found',
    })
    for (const name of ['a b', '-x', 'a..b', 'é', 'x'.repeat(101)]) {
      expect((await branch(h.world.member, { name })).status, name).toBe(400)
    }
  })

  it('traduit les échecs de GitLab en 502 avec un code, jamais son message', async () => {
    await arrange()
    h.fake.failAlways.set('POST /api/v4/projects/7/repository/branches', 403)
    const forbidden = await branch()
    h.fake.failAlways.set('POST /api/v4/projects/7/repository/branches', 500)
    const broken = await branch()

    expect(forbidden.body).toMatchObject({ statusCode: 502, reason: 'gitlab_forbidden' })
    expect(broken.body).toMatchObject({ statusCode: 502, reason: 'gitlab_unreachable' })
    expect(JSON.stringify([forbidden.body, broken.body])).not.toContain('forced failure')
    // Une écriture refusée en 500 n est pas rejouée : un seul envoi.
    expect(posts('/repository/branches')).toHaveLength(2)
  })

  it('réserve les actions à qui peut modifier le ticket : le déclarant, le responsable, ou qui modifie tout', async () => {
    await arrange()

    expect((await branch(h.world.viewer)).status).toBe(403)
    expect((await branch(h.world.otherMember)).status).toBe(403)
    expect((await branch(h.world.outsider)).status).toBe(404)
    expect((await mergeRequest(h.world.otherMember, { sourceBranch: 'x' })).status).toBe(403)
    expect(posts('/repository/branches')).toHaveLength(0)

    await send(h.context, h.world.lead, 'patch', `${h.world.base}/issues/1`, {
      version: 1,
      assigneeId: h.world.otherMember.id,
    })
    expect((await branch(h.world.otherMember, { name: 'glx-1-a' })).status).toBe(201)
    expect((await branch(h.world.lead, { name: 'glx-1-b' })).status).toBe(201)
    expect((await branch(h.world.member, { name: 'glx-1-c' })).status).toBe(201)
  })

  it('demande un lien actif, et lequel quand il y en a plusieurs', async () => {
    await arrange()
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: false,
    })

    expect((await branch()).body).toMatchObject({ statusCode: 409, reason: 'no_link' })
    expect((await branch(h.world.member, { linkId })).body).toMatchObject({
      statusCode: 409,
      reason: 'link_disabled',
    })
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: true,
    })

    h.fake.addProject(8, 'group/other')
    const second = await send(h.context, h.world.admin, 'post', `${h.world.base}/gitlab/links`, {
      connectionId,
      project: 'group/other',
    })
    expect(second.status).toBe(201)
    expect((await branch()).body).toMatchObject({ statusCode: 409, reason: 'link_required' })
    const chosen = await branch(h.world.member, { linkId: second.body.id, name: 'glx-1-x' })
    expect(chosen.body.branch).toMatchObject({ repository: 'group/other' })
    expect(
      (await branch(h.world.member, { linkId: '00000000-0000-7000-8000-000000000009' })).status,
    ).toBe(404)
  })

  it('crée la demande de fusion d une branche existante, et dit dans GitLab qui l a demandée et pour quel ticket', async () => {
    await arrange()
    expect(
      (await mergeRequest(h.world.lead, { sourceBranch: 'glx-1-absente' })).body,
    ).toMatchObject({
      statusCode: 409,
      reason: 'branch_missing',
    })
    await branch(h.world.lead, { name: 'glx-1-page' })
    const created = await mergeRequest(h.world.lead, { sourceBranch: 'glx-1-page' })

    expect(created.status).toBe(201)
    expect(created.body.mergeRequest).toMatchObject({
      iid: 1,
      title: 'GLX-1 Corriger la page Connexion',
      state: 'opened',
      sourceBranch: 'glx-1-page',
      targetBranch: 'main',
    })
    const [stored] = h.gitlabProject.mergeRequests
    expect(stored?.description).toContain('Jalon')
    expect(stored?.description).toContain('par lead')
    expect(stored?.description).toContain('GLX-1')
    expect(stored?.description).not.toContain(h.world.lead.email)
    const view = await send(h.context, h.world.viewer, 'get', dev(''))
    expect(view.body.mergeRequests).toMatchObject([
      { iid: 1, state: 'opened', sourceBranch: 'glx-1-page' },
    ])

    expect((await mergeRequest(h.world.lead, { sourceBranch: 'glx-1-page' })).body).toMatchObject({
      statusCode: 409,
      reason: 'merge_request_exists',
    })
  })

  it('refuse le titre vide ou trop long et traduit un refus de GitLab', async () => {
    await arrange()
    await branch(h.world.member, { name: 'glx-1-page' })

    expect(
      (await mergeRequest(h.world.member, { sourceBranch: 'glx-1-page', title: '' })).status,
    ).toBe(400)
    expect(
      (await mergeRequest(h.world.member, { sourceBranch: 'glx-1-page', title: 'x'.repeat(256) }))
        .status,
    ).toBe(400)
    h.fake.failAlways.set('POST /api/v4/projects/7/merge_requests', 422)
    expect((await mergeRequest(h.world.member, { sourceBranch: 'glx-1-page' })).body).toMatchObject(
      {
        statusCode: 409,
        reason: 'merge_request_rejected',
      },
    )
  })

  it('consigne les créations', async () => {
    await arrange()
    await branch(h.world.member, { name: 'glx-1-page' })
    await mergeRequest(h.world.member, { sourceBranch: 'glx-1-page' })
    const audit = await h.context.prisma.auditEvent.findMany({ where: { targetId: linkId } })

    expect(audit.map((event) => event.action)).toEqual(
      expect.arrayContaining(['gitlab.branch_created', 'gitlab.merge_request_created']),
    )
  })
})
