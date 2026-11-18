import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { captureLogs } from '../support/accounts.js'
import {
  mergeRequestPayload,
  pipelinePayload,
  pushPayload,
  releasePayload,
  sha,
} from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

type Development = {
  links: { id: string; repository: string; enabled: boolean; defaultBranch: string | null }[]
  branches: Record<string, unknown>[]
  commits: Record<string, unknown>[]
  commitCount: number
  mergeRequests: Record<string, unknown>[]
  releases: Record<string, unknown>[]
}

describe('GitLab : données de développement des tickets', () => {
  let h: GitlabHarness
  let linkId: string
  let secret: string
  let deliveries = 0

  beforeAll(async () => {
    h = await startGitlabHarness('GLD')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const arrange = async (): Promise<void> => {
    ;({ id: linkId, secret } = await h.link((await h.connect()).id))
    await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })
    await createIssue(h.context, h.world, h.world.member, { title: 'Deuxième' })
  }
  const feed = async (payload: unknown): Promise<void> => {
    deliveries += 1
    const response = await h.deliver(linkId, secret, payload, {
      'Idempotency-Key': `d-${deliveries}`,
    })
    expect(response.status).toBe(202)
    await h.worker.drain()
  }
  const development = async (number: number, who = h.world.viewer): Promise<Development> =>
    (await send(h.context, who, 'get', `${h.world.base}/issues/${number}/development`))
      .body as Development

  it('lie une branche et ses commits aux tickets du projet que leur nom ou leur message citent, et à eux seuls', async () => {
    await arrange()
    await feed(
      pushPayload(h.gitlabProject, {
        branch: 'gld-1-corriger-la-page',
        created: true,
        commits: [
          { id: sha(11), message: 'Premier correctif' },
          { id: sha(12), message: 'GLD-2 : touche aussi le second\n\ndétail' },
          { id: sha(13), message: 'OTHER-3 appartient à un autre projet' },
        ],
      }),
    )

    const first = await development(1)
    expect(first.branches).toMatchObject([
      {
        name: 'gld-1-corriger-la-page',
        repository: 'group/app',
        deleted: false,
        lastPushCommits: 3,
        webUrl: `${h.gitlabProject.web_url}/-/tree/gld-1-corriger-la-page`,
      },
    ])
    expect(first.commits).toHaveLength(3)
    const second = await development(2)
    expect(second.commits.map((commit) => commit.title)).toEqual(['GLD-2 : touche aussi le second'])
    expect(second.branches).toHaveLength(1)
    const stored = await h.context.prisma.gitlabCommit.findMany()
    expect(stored.flatMap((commit) => commit.issueNumbers)).not.toContain(3)
    expect((await development(1)).links).toEqual([
      { id: linkId, repository: 'group/app', enabled: true, defaultBranch: 'main' },
    ])
  })

  it('note le total des commits d un envoi et ne sert que les 50 plus récents', async () => {
    await arrange()
    for (const round of [0, 1, 2]) {
      const commits = Array.from({ length: 20 }, (_, index) => ({
        id: sha(100 + round * 20 + index),
        message: `GLD-1 étape ${round}-${index}`,
        timestamp: `2026-03-0${round + 1}T10:00:${String(index).padStart(2, '0')}+00:00`,
      }))
      await feed(pushPayload(h.gitlabProject, { branch: 'gld-1-long', commits, total: 45 }))
    }

    const view = await development(1)
    expect(view.branches[0]).toMatchObject({ lastPushCommits: 45 })
    expect(view.commits).toHaveLength(50)
    expect(view.commitCount).toBe(60)
    expect(view.commits[0]?.title).toBe('GLD-1 étape 2-19')
    expect(view.commits.at(-1)?.title).toBe('GLD-1 étape 0-10')
  })

  it('garde l état d une demande de fusion, un événement plus ancien ne l écrase pas, les dates des deux formes sont lues', async () => {
    await arrange()
    const base = { iid: 5, title: 'GLD-1 Corriger', source: 'gld-1-fix', target: 'main' }
    await feed(
      mergeRequestPayload(h.gitlabProject, {
        ...base,
        action: 'merge',
        state: 'merged',
        updatedAt: '2026-03-02T10:05:00.000Z',
      }),
    )
    await feed(
      mergeRequestPayload(h.gitlabProject, {
        ...base,
        action: 'open',
        state: 'opened',
        updatedAt: '2026-03-02T10:00:00.000Z',
      }),
    )

    expect((await development(1)).mergeRequests).toMatchObject([
      {
        iid: 5,
        state: 'merged',
        targetBranch: 'main',
        sourceBranch: 'gld-1-fix',
        webUrl: `${h.gitlabProject.web_url}/-/merge_requests/5`,
      },
    ])
    await feed(
      mergeRequestPayload(h.gitlabProject, {
        iid: 6,
        title: 'GLD-2 ancien format',
        action: 'open',
        legacyTime: true,
      }),
    )
    expect((await development(2)).mergeRequests).toHaveLength(1)
  })

  it('montre le dernier pipeline par demande de fusion et par branche, sans qu un état ancien reprenne le dessus', async () => {
    await arrange()
    await feed(
      pushPayload(h.gitlabProject, {
        branch: 'gld-1-ci',
        commits: [{ id: sha(31), message: 'GLD-1 ci' }],
      }),
    )
    await feed(
      mergeRequestPayload(h.gitlabProject, {
        iid: 8,
        title: 'GLD-1 ci',
        source: 'gld-1-ci',
        action: 'open',
      }),
    )
    await feed(
      pipelinePayload(h.gitlabProject, {
        id: 3_000_000_001,
        ref: 'gld-1-ci',
        status: 'running',
        iid: 8,
      }),
    )
    await feed(
      pipelinePayload(h.gitlabProject, {
        id: 3_000_000_001,
        ref: 'gld-1-ci',
        status: 'success',
        iid: 8,
        finishedAt: '2026-03-02T10:03:00.000Z',
      }),
    )
    await feed(
      pipelinePayload(h.gitlabProject, {
        id: 3_000_000_001,
        ref: 'gld-1-ci',
        status: 'running',
        iid: 8,
      }),
    )

    const view = await development(1)
    expect(view.mergeRequests[0]).toMatchObject({ pipeline: { status: 'success' } })
    expect(view.branches[0]).toMatchObject({ pipeline: { status: 'success' } })
    expect((view.mergeRequests[0]?.pipeline as { webUrl: string }).webUrl).toContain(
      '/-/pipelines/3000000001',
    )
  })

  it('montre les publications qui citent le ticket ou portent le nom de sa version', async () => {
    await arrange()
    const created = await send(h.context, h.world.lead, 'post', `${h.world.base}/versions`, {
      name: '1.2',
    })
    await send(h.context, h.world.lead, 'patch', `${h.world.base}/issues/2`, {
      version: 1,
      fixVersionId: created.body.id,
    })
    await feed(releasePayload(h.gitlabProject, { tag: 'v1.1', description: 'Corrige GLD-1' }))
    await feed(releasePayload(h.gitlabProject, { tag: 'v1.2' }))
    await feed(releasePayload(h.gitlabProject, { tag: 'v0.9', action: 'delete' }))

    expect((await development(1)).releases.map((release) => release['tag'])).toEqual(['v1.1'])
    expect((await development(2)).releases.map((release) => release['tag'])).toEqual(['v1.2'])
    await feed(
      releasePayload(h.gitlabProject, {
        tag: 'v1.1',
        description: 'Corrige GLD-1',
        action: 'delete',
      }),
    )
    expect((await development(1)).releases).toEqual([])
  })

  it('n affiche jamais une adresse d une autre origine que celle de la connexion', async () => {
    await arrange()
    const foreign = { ...h.gitlabProject, web_url: 'https://evil.example.com/group/app' }
    await feed(
      pushPayload(foreign, { branch: 'gld-1-x', commits: [{ id: sha(41), message: 'GLD-1' }] }),
    )
    const mr = mergeRequestPayload(h.gitlabProject, { iid: 9, title: 'GLD-1', action: 'open' })
    ;(mr['object_attributes'] as Record<string, unknown>)['url'] = 'https://evil.example.com/mr/9'
    await feed(mr)

    const view = await development(1)
    expect(view.branches[0]?.['webUrl']).toBeNull()
    expect(view.commits[0]?.['webUrl']).toBeNull()
    expect(view.mergeRequests[0]?.['webUrl']).toBeNull()
  })

  it('marque une branche supprimée, ignore une charge d un autre projet GitLab et une étiquette sans effet', async () => {
    await arrange()
    await feed(
      pushPayload(h.gitlabProject, { branch: 'gld-1-a', commits: [{ id: sha(51), message: 'x' }] }),
    )
    await feed(pushPayload(h.gitlabProject, { branch: 'gld-1-a', deleted: true }))
    expect((await development(1)).branches[0]).toMatchObject({ name: 'gld-1-a', deleted: true })

    const other = h.fake.addProject(99, 'group/other')
    await feed(
      pushPayload(other, { branch: 'gld-2-b', commits: [{ id: sha(52), message: 'GLD-2' }] }),
    )
    expect((await development(2)).branches).toEqual([])
  })

  it('abandonne une charge dont un champ attendu manque, journalise le chemin du champ et jamais une valeur', async () => {
    await arrange()
    const bad = mergeRequestPayload(h.gitlabProject, {
      iid: 1,
      title: 'valeur-sensible-du-titre',
      action: 'open',
    })
    delete (bad['object_attributes'] as Record<string, unknown>)['iid']
    const logs = await captureLogs(async () => {
      await feed(bad)
    })

    expect(logs).toContain('object_attributes.iid')
    expect(logs).not.toContain('valeur-sensible-du-titre')
    const dead = await h.context.prisma.gitlabEvent.findFirstOrThrow({ where: { state: 'dead' } })
    expect(dead.lastError).toBe('shape')
  })

  it('suit la visibilité du projet : lecture pour les lecteurs, 404 pour les autres, 404 pour un ticket inconnu', async () => {
    await arrange()

    expect(
      (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/1/development`)).status,
    ).toBe(200)
    expect(
      (await send(h.context, h.world.outsider, 'get', `${h.world.base}/issues/1/development`))
        .status,
    ).toBe(404)
    expect(
      (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/99/development`))
        .status,
    ).toBe(404)
    expect(await development(1)).toMatchObject({
      branches: [],
      commits: [],
      commitCount: 0,
      mergeRequests: [],
      releases: [],
    })
  })
})
