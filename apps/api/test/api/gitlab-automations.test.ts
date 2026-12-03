import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { mergeRequestPayload } from '../support/fake-gitlab/payloads.js'
import { startGitlabHarness } from '../support/gitlab.js'
import type { GitlabHarness } from '../support/gitlab.js'
import { roleIdOf, send } from '../support/people.js'
import { createIssue } from '../support/tickets.js'

type Rule = Record<string, unknown>

describe('GitLab : règles d automatisation', () => {
  let h: GitlabHarness
  let linkId: string
  let secret: string
  let botId: number
  let deliveries = 0

  beforeAll(async () => {
    h = await startGitlabHarness('GLA')
  })

  afterAll(async () => {
    await h.close()
  })

  afterEach(async () => {
    await h.clean()
  })

  const status = (name: 'À faire' | 'En cours' | 'Examiner' | 'Terminé'): string =>
    h.world.statuses[name]
  const rules = `${'/gitlab/automations'}`
  const rule = async (body: Rule, expected = 201) => {
    const created = await send(h.context, h.world.admin, 'post', `${h.world.base}${rules}`, {
      linkId,
      trigger: 'merge_request_opened',
      targetStatusId: status('En cours'),
      ...body,
    })
    expect(created.status).toBe(expected)

    return created
  }
  const arrange = async (): Promise<void> => {
    const connection = await h.connect()
    botId = connection.bot.id
    ;({ id: linkId, secret } = await h.link(connection.id))
    await createIssue(h.context, h.world, h.world.member, { title: 'Premier' })
  }
  const feed = async (payload: unknown): Promise<void> => {
    deliveries += 1
    await h.deliver(linkId, secret, payload, { 'Idempotency-Key': `a-${deliveries}` })
    await h.worker.drain()
  }
  const statusOf = async (number: number): Promise<string> =>
    (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/${number}`)).body.status
      .name as string
  const setStatus = async (number: number, name: Parameters<typeof status>[0]): Promise<void> => {
    const issue = (await send(h.context, h.world.admin, 'get', `${h.world.base}/issues/${number}`))
      .body
    const offered = (
      await send(h.context, h.world.admin, 'get', `${h.world.base}/issues/${number}/transitions`)
    ).body.transitions as { id: string; toStatus: { name: string } }[]
    const step = offered.find((transition) => transition.toStatus.name === name)
    const moved = await send(
      h.context,
      h.world.admin,
      'post',
      `${h.world.base}/issues/${number}/transitions`,
      {
        transitionId: step?.id,
        version: issue.version,
      },
    )
    expect(moved.status).toBe(200)
  }
  const mr = (input: Parameters<typeof mergeRequestPayload>[1]) =>
    mergeRequestPayload(h.gitlabProject, input)

  it('crée, lit, change et supprime une règle, avec trace, et refuse ce qui ne tient pas', async () => {
    await arrange()
    const created = await rule({ targetBranchPattern: 'release/*', fromDone: true })

    expect(created.body).toMatchObject({
      trigger: 'merge_request_opened',
      targetBranchPattern: 'release/*',
      fromDone: true,
      enabled: true,
      link: { id: linkId, repository: 'group/app' },
      targetStatus: { name: 'En cours', category: 'in_progress' },
    })
    const listed = await send(h.context, h.world.viewer, 'get', `${h.world.base}${rules}`)
    expect(listed.body.automations).toHaveLength(1)
    expect(listed.body.links).toEqual([
      { id: linkId, repository: 'group/app', enabled: true, webhook: true },
    ])
    const path = `${h.world.base}${rules}/${created.body.id as string}`
    const changed = await send(h.context, h.world.admin, 'patch', path, {
      enabled: false,
      targetBranchPattern: null,
    })
    expect(changed.body).toMatchObject({ enabled: false, targetBranchPattern: null })
    expect((await send(h.context, h.world.admin, 'delete', path)).status).toBe(204)

    await rule({ targetBranchPattern: 'bad pattern!' }, 400)
    await rule({ trigger: 'merge_request_pushed' }, 400)
    expect(
      (await rule({ targetStatusId: '00000000-0000-7000-8000-000000000009' }, 409)).body.reason,
    ).toBe('automation_invalid')
    await rule({ linkId: '00000000-0000-7000-8000-000000000009' }, 404)
    const audit = await h.context.prisma.auditEvent.findMany({
      where: { targetId: created.body.id as string },
    })
    expect(audit.map((event) => event.action).sort()).toEqual([
      'gitlab.automation_created',
      'gitlab.automation_deleted',
      'gitlab.automation_updated',
    ])
  })

  it('déplace le ticket cité par une demande de fusion ouverte, avec un auteur système qui nomme la demande', async () => {
    await arrange()
    await rule({})
    await feed(mr({ iid: 4, title: 'GLA-1 Corriger', action: 'open' }))

    expect(await statusOf(1)).toBe('En cours')
    const history = await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/1/history`)
    const change = (history.body.changes as Record<string, unknown>[]).find(
      (entry) => entry['field'] === 'status',
    )
    expect(change).toMatchObject({
      actor: null,
      before: { name: 'À faire' },
      after: {
        name: 'En cours',
        source: {
          system: 'gitlab',
          mergeRequest: { iid: 4, title: 'GLA-1 Corriger', repository: 'group/app' },
        },
      },
    })
  })

  it('applique chaque déclencheur et le motif de branche cible, et ignore les clés d un autre projet', async () => {
    await arrange()
    await rule({
      trigger: 'merge_request_merged',
      targetStatusId: status('Terminé'),
      targetBranchPattern: 'release/*',
    })
    await rule({ trigger: 'merge_request_closed', targetStatusId: status('À faire') })
    await setStatus(1, 'En cours')

    await feed(
      mr({
        iid: 1,
        title: 'GLA-1',
        action: 'merge',
        state: 'merged',
        target: 'main',
        updatedAt: '2026-03-02T10:01:00.000Z',
      }),
    )
    expect(await statusOf(1)).toBe('En cours')
    await feed(
      mr({
        iid: 2,
        title: 'GLA-1',
        action: 'merge',
        state: 'merged',
        target: 'release/1.0',
        updatedAt: '2026-03-02T10:02:00.000Z',
      }),
    )
    expect(await statusOf(1)).toBe('Terminé')

    await createIssue(h.context, h.world, h.world.member, { title: 'Second' })
    await setStatus(2, 'En cours')
    await feed(
      mr({
        iid: 3,
        title: 'OTHER-2 autre projet',
        action: 'merge',
        state: 'merged',
        target: 'release/1.0',
      }),
    )
    expect(await statusOf(2)).toBe('En cours')
    await feed(
      mr({
        iid: 3,
        title: 'GLA-2',
        action: 'close',
        state: 'closed',
        updatedAt: '2026-03-02T11:00:00.000Z',
      }),
    )
    expect(await statusOf(2)).toBe('À faire')
  })

  it('exige une transition depuis le statut courant, et ignore les limites de rôle de cette transition', async () => {
    await arrange()
    await rule({ targetStatusId: status('Examiner') })
    const transitions = (await send(h.context, h.world.admin, 'get', `${h.world.base}/workflow`))
      .body.transitions as {
      id: string
      toStatusId: string
    }[]
    const open = transitions.find((transition) => transition.toStatusId === status('Examiner'))
    await send(
      h.context,
      h.world.admin,
      'delete',
      `${h.world.base}/workflow/transitions/${open?.id}`,
    )

    await feed(mr({ iid: 1, title: 'GLA-1', action: 'open' }))
    expect(await statusOf(1)).toBe('À faire')

    // Une transition réservée au rôle d administrateur du projet : la règle passe, elle n a pas besoin du rôle.
    await send(h.context, h.world.admin, 'post', `${h.world.base}/workflow/transitions`, {
      name: 'Examiner',
      fromStatusId: status('À faire'),
      toStatusId: status('Examiner'),
      roleIds: [await roleIdOf(h.context, 'project-admin')],
    })
    await feed(
      mr({ iid: 1, title: 'GLA-1', action: 'reopen', updatedAt: '2026-03-02T10:30:00.000Z' }),
    )
    expect(await statusOf(1)).toBe('Examiner')
  })

  it('ne sort pas un ticket d un statut terminé, sauf si la règle le dit', async () => {
    await arrange()
    const guarded = await rule({})
    await setStatus(1, 'Terminé')

    await feed(mr({ iid: 1, title: 'GLA-1', action: 'open' }))
    expect(await statusOf(1)).toBe('Terminé')
    await send(
      h.context,
      h.world.admin,
      'patch',
      `${h.world.base}${rules}/${guarded.body.id as string}`,
      { fromDone: true },
    )
    await feed(
      mr({ iid: 1, title: 'GLA-1', action: 'reopen', updatedAt: '2026-03-02T10:30:00.000Z' }),
    )
    expect(await statusOf(1)).toBe('En cours')
  })

  it('ne prévient qu une fois les observateurs, sans auteur, et pas du tout quand le ticket y est déjà', async () => {
    await arrange()
    await rule({})
    const count = () =>
      h.context.prisma.notification.count({
        where: { kind: 'status_changed', recipientId: h.world.member.id },
      })

    await feed(mr({ iid: 1, title: 'GLA-1', action: 'open' }))
    await feed(
      mr({ iid: 1, title: 'GLA-1', action: 'reopen', updatedAt: '2026-03-02T10:30:00.000Z' }),
    )

    expect(await count()).toBe(1)
    const notification = await h.context.prisma.notification.findFirstOrThrow({
      where: { kind: 'status_changed' },
    })
    expect(notification.actorId).toBeNull()
    expect(notification.source).toEqual({
      system: 'gitlab',
      toStatus: 'En cours',
      mergeRequest: { iid: 1, title: 'GLA-1', repository: 'group/app' },
    })
    const listed = await send(h.context, h.world.member, 'get', '/api/notifications')
    expect(listed.body.notifications[0]).toMatchObject({
      kind: 'status_changed',
      actor: null,
      source: {
        system: 'gitlab',
        toStatus: 'En cours',
        mergeRequest: { iid: 1, repository: 'group/app' },
      },
    })
    expect(JSON.stringify(listed.body)).not.toContain('http')
  })

  it('ne déclenche rien pour un événement du robot, un événement périmé, une règle ou un lien désactivés', async () => {
    await arrange()
    const created = await rule({})
    await feed(mr({ iid: 1, title: 'GLA-1', action: 'open', userId: botId }))
    expect(await statusOf(1)).toBe('À faire')
    expect(await h.context.prisma.gitlabMergeRequest.count()).toBe(1)

    await feed(
      mr({
        iid: 2,
        title: 'GLA-1',
        action: 'update',
        state: 'opened',
        updatedAt: '2026-03-02T10:05:00.000Z',
      }),
    )
    await feed(
      mr({ iid: 2, title: 'GLA-1', action: 'open', updatedAt: '2026-03-02T10:00:00.000Z' }),
    )
    expect(await statusOf(1)).toBe('À faire')

    const path = `${h.world.base}${rules}/${created.body.id as string}`
    await send(h.context, h.world.admin, 'patch', path, { enabled: false })
    await feed(mr({ iid: 3, title: 'GLA-1', action: 'open' }))
    expect(await statusOf(1)).toBe('À faire')
    await send(h.context, h.world.admin, 'patch', path, { enabled: true })
    await send(h.context, h.world.admin, 'patch', `${h.world.base}/gitlab/links/${linkId}`, {
      enabled: false,
    })
    expect(
      (await h.deliver(linkId, secret, mr({ iid: 4, title: 'GLA-1', action: 'open' }))).status,
    ).toBe(404)
    expect(await statusOf(1)).toBe('À faire')
  })

  it('déplace malgré une limite d en-cours bloquante, et l historique dit que la limite est dépassée par une automatisation', async () => {
    await arrange()
    await createIssue(h.context, h.world, h.world.member, { title: 'Second' })
    await rule({})
    const limit = await send(
      h.context,
      h.world.admin,
      'patch',
      `${h.world.base}/workflow/statuses/${status('En cours')}`,
      { wipLimit: 1 },
    )
    const blocking = await send(
      h.context,
      h.world.admin,
      'put',
      `${h.world.base}/workflow/wip-blocking`,
      { blocking: true },
    )
    expect([limit.status, blocking.status]).toEqual([200, 204])
    await feed(mr({ iid: 5, title: 'GLA-1 Premier', action: 'open' }))
    await feed(mr({ iid: 6, title: 'GLA-2 Second', action: 'open' }))

    const changeOf = async (number: number): Promise<Record<string, unknown> | undefined> =>
      (
        (await send(h.context, h.world.viewer, 'get', `${h.world.base}/issues/${number}/history`))
          .body.changes as Record<string, unknown>[]
      ).find((entry) => entry['field'] === 'status')
    const board = await send(h.context, h.world.viewer, 'get', `${h.world.base}/board`)
    const column = (board.body.columns as { status: { name: string }; wipCount: number }[]).find(
      (entry) => entry.status.name === 'En cours',
    )

    expect(await statusOf(1)).toBe('En cours')
    expect(await statusOf(2)).toBe('En cours')
    expect((await changeOf(1))?.['after']).not.toHaveProperty('wipLimitExceeded')
    expect(await changeOf(2)).toMatchObject({
      actor: null,
      after: { name: 'En cours', wipLimitExceeded: true, source: { system: 'gitlab' } },
    })
    expect(column?.wipCount).toBe(2)
  })

  it('réserve l écriture des règles à qui gère le workflow', async () => {
    await arrange()
    const body = { linkId, trigger: 'merge_request_opened', targetStatusId: status('En cours') }

    expect(
      (await send(h.context, h.world.lead, 'post', `${h.world.base}${rules}`, body)).status,
    ).toBe(403)
    expect((await send(h.context, h.world.outsider, 'get', `${h.world.base}${rules}`)).status).toBe(
      404,
    )
  })
})
