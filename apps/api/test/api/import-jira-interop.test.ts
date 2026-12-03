import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { textDoc } from '../support/content.js'
import {
  createJalonUsers,
  startHarness,
  STANDARD_MAPPING,
  USER_SUFFIX,
} from '../support/jira-import.js'
import type { ImportHarness } from '../support/jira-import.js'
import { person, send } from '../support/people.js'
import type { Person } from '../support/people.js'

type IssueBody = {
  id: string
  key: string
  number: number
  version: number
  title: string
  priority: string
  createdAt: string
  updatedAt: string
  labels: string[]
  custom: Record<string, unknown>
  type: { name: string }
  status: { name: string }
  parent: { key: string } | null
  assignee: { displayName: string } | null
  commentCount: number
  attachmentCount: number
  linkCount: number
  watcherCount: number
}

describe("un projet importé se comporte comme un projet créé par l'API", () => {
  let h: ImportHarness
  let context: AccountsContext
  let admin: Person
  let base: string

  const get = async <T>(path: string): Promise<T> => {
    const response = await send(context, admin, 'get', `${base}${path}`)
    expect(response.status, path).toBe(200)

    return response.body as T
  }
  const list = async (query: string): Promise<string[]> =>
    (await get<{ issues: IssueBody[] }>(`/issues?${query}`)).issues.map((issue) => issue.key)
  const search = async (word: string): Promise<string[]> => {
    const response = await send(context, admin, 'get', `/api/search?q=${encodeURIComponent(word)}`)
    expect(response.status).toBe(200)

    return (response.body as { results: { key: string }[] }).results.map((result) => result.key)
  }

  beforeAll(async () => {
    h = await startHarness()
    context = await createAccountsApp()
    await h.reset()
    await createJalonUsers(h.prisma)
    expect((await h.run({ apply: true }, STANDARD_MAPPING)).code).toBe(0)
    const project = await h.prisma.project.findUniqueOrThrow({ where: { key: 'ORC' } })
    base = `/api/projects/${project.id}`
    admin = await person(context, `viewer-int${USER_SUFFIX}`)
    await grantRole(h.prisma, { type: 'user', id: admin.id }, 'project-admin', project.id)
  })

  afterAll(async () => {
    await context.app.close()
    await h.close()
  })

  it('lit un ticket importé : numéro, dates, parent, type, statut, compteurs et champs', async () => {
    const task = await get<IssueBody>('/issues/2')

    expect(task).toMatchObject({
      key: 'ORC-2',
      number: 2,
      title: 'Préparer les pommes',
      priority: 'medium',
      createdAt: '2024-01-10T09:00:00.000Z',
      updatedAt: '2024-02-01T10:30:00.000Z',
      parent: { key: 'ORC-1' },
      type: { name: 'Tâche' },
      status: { name: 'À faire' },
      assignee: { displayName: 'Bob Jalon' },
      commentCount: 3,
      attachmentCount: 1,
      linkCount: 2,
      watcherCount: 2,
      labels: ['pommes', 'urgent'],
    })
    expect(task.custom).toMatchObject({
      story_point_estimate: 5,
      severity: { label: 'Major' },
      release_date: '2024-05-01',
    })
    expect((await get<IssueBody>('/issues/5')).key).toBe('ORC-5')
    const byKey = await send(context, admin, 'get', '/api/issues/ORC-7')
    expect(byKey.status).toBe(200)
  })

  it('liste et filtre les tickets importés, par statut, type, assigné, étiquette, priorité, parent et champ', async () => {
    const workflow = await get<{
      statuses: { id: string; name: string }[]
      types: { id: string; name: string }[]
    }>('/workflow')
    const status = (name: string): string =>
      workflow.statuses.find((entry) => entry.name === name)?.id ?? ''
    const type = (name: string): string =>
      workflow.types.find((entry) => entry.name === name)?.id ?? ''
    const bob = (await h.prisma.user.findUniqueOrThrow({ where: { email: `bob${USER_SUFFIX}` } }))
      .id
    const epic = (await get<IssueBody>('/issues/1')).id

    expect(await list('')).toEqual(['ORC-7', 'ORC-3', 'ORC-2', 'ORC-1'])
    expect(await list('subtasks=true')).toEqual(['ORC-7', 'ORC-5', 'ORC-3', 'ORC-2', 'ORC-1'])
    expect(await list(`status=${status('Terminé')}`)).toEqual(['ORC-3'])
    expect(await list(`status=${status('Blocked')}&subtasks=true`)).toEqual(['ORC-5'])
    expect(await list(`type=${type('Tâche')}`)).toEqual(['ORC-7', 'ORC-2'])
    expect(await list(`assignee=${bob}`)).toEqual(['ORC-2'])
    expect(await list('assignee=none&sort=number&order=asc')).toEqual(['ORC-1', 'ORC-7'])
    expect(await list('label=urgent')).toEqual(['ORC-2'])
    expect(await list('priority=high')).toEqual(['ORC-1'])
    expect(await list(`parent=${epic}`)).toEqual(['ORC-7', 'ORC-2'])
    expect(await list('parent=' + (await get<IssueBody>('/issues/2')).id)).toEqual(['ORC-5'])
    expect(await list('cf.story_point_estimate=5')).toEqual(['ORC-2'])
    expect(await list('dueBefore=2024-12-31')).toEqual(['ORC-2'])
    expect(await list('sort=number&order=asc&limit=2')).toEqual(['ORC-1', 'ORC-2'])
  })

  it('trouve les mots des titres, des descriptions et des commentaires importés', async () => {
    expect(await search('zeppelin')).toEqual(['ORC-3'])
    expect(await search('poires')).toEqual(['ORC-2'])
    expect(await search('verger')).toContain('ORC-1')
    expect(await search('livraison')).toEqual(['ORC-2'])
  })

  it("sert l'historique importé dans l'ordre, avec auteur et dates de Jira", async () => {
    const history = await get<{
      changes: {
        field: string
        actor: { displayName: string } | null
        createdAt: string
        before: unknown
        after: unknown
      }[]
    }>('/issues/2/history')
    const fields = history.changes.map((change) => change.field)

    expect(history.changes[0]).toMatchObject({
      field: 'created',
      actor: null,
      createdAt: '2024-01-10T09:00:00.000Z',
    })
    expect(history.changes.find((change) => change.field === 'status')).toMatchObject({
      field: 'status',
      actor: { displayName: 'Alice Jalon' },
      createdAt: '2024-01-11T09:00:00.000Z',
      before: { name: 'To Do' },
      after: { name: 'In Progress' },
    })
    expect(fields).toContain('jira:Team')
    expect(fields).toContain('description')
    expect(fields).toContain('attachment')
    expect(fields).toContain('link')
    const times = history.changes.map((change) => change.createdAt)
    expect([...times].sort()).toEqual(times)
  })

  it('sert les commentaires, les liens, les pièces jointes et les observateurs', async () => {
    const comments = await get<{
      comments: { author: { displayName: string } | null; createdAt: string }[]
    }>('/issues/2/comments')
    const links = await get<{
      links: { relation: string; issue: { visible: boolean; key?: string } }[]
    }>('/issues/7/links')
    const attachments = await get<{
      attachments: { id: string; fileName: string; contentType: string; size: number }[]
    }>('/issues/2/attachments')
    const watchers = await get<{ watchers: { displayName: string }[] }>('/issues/2/watchers')

    expect(comments.comments.map((comment) => comment.author?.displayName ?? null)).toEqual([
      'Alice Jalon',
      null,
      null,
    ])
    expect(
      links.links
        .map((link) => `${link.relation}:${link.issue.visible ? link.issue.key : 'hidden'}`)
        .sort(),
    ).toEqual(['blocks:hidden', 'duplicated_by:ORC-3', 'relates:ORC-2'].sort())
    expect(attachments.attachments).toMatchObject([
      { fileName: 'diagram.png', contentType: 'image/png', size: 19 },
    ])
    expect(watchers.watchers.map((watcher) => watcher.displayName).sort()).toEqual([
      'Alice Jalon',
      'Bob Jalon',
    ])
    const content = await send(
      context,
      admin,
      'get',
      `${base}/issues/2/attachments/${attachments.attachments[0]?.id}/content`,
    )
    expect(content.status).toBe(200)
    expect(content.headers['content-type']).toContain('image/png')
    expect(content.headers['content-disposition']).toContain('inline')
  })

  it('modifie un ticket importé, change son statut et ajoute un commentaire par les routes normales', async () => {
    const before = await get<IssueBody>('/issues/2')
    const patched = await send(context, admin, 'patch', `${base}/issues/2`, {
      version: before.version,
      title: 'Pommes triées',
      custom: { story_point_estimate: 8 },
    })
    expect(patched.status).toBe(200)
    expect(patched.body).toMatchObject({
      title: 'Pommes triées',
      version: before.version + 1,
      custom: { story_point_estimate: 8 },
    })
    expect(new Date((patched.body as IssueBody).updatedAt).getTime()).toBeGreaterThan(
      new Date(before.updatedAt).getTime(),
    )

    const transitions = await get<{ transitions: { id: string; toStatus: { name: string } }[] }>(
      '/issues/2/transitions',
    )
    const done = transitions.transitions.find(
      (transition) => transition.toStatus.name === 'Terminé',
    )
    // Le ticket 2 a une sous-tâche ouverte (importée de Jira) : le passage au statut terminé demande confirmation.
    const refused = await send(context, admin, 'post', `${base}/issues/2/transitions`, {
      transitionId: done?.id,
      version: before.version + 1,
    })
    expect(refused.status).toBe(409)
    expect(refused.body).toMatchObject({ reason: 'subtasks_not_done', openSubtasks: 1 })
    const moved = await send(context, admin, 'post', `${base}/issues/2/transitions`, {
      transitionId: done?.id,
      version: before.version + 1,
      confirmSubtasks: true,
    })
    expect(moved.status).toBe(200)
    expect(moved.body).toMatchObject({ status: { name: 'Terminé' } })

    const comment = await send(context, admin, 'post', `${base}/issues/2/comments`, {
      body: textDoc('un perroquet est passé'),
    })
    expect(comment.status).toBe(201)
    expect(await search('perroquet')).toEqual(['ORC-2'])
    expect(await search('poires')).toEqual(['ORC-2'])
    expect(await search('Pommes triées')).toContain('ORC-2')

    const history = await get<{ changes: { field: string }[] }>('/issues/2/history')
    expect(history.changes.slice(-3).map((change) => change.field)).toEqual([
      'title',
      'custom:story_point_estimate',
      'status',
    ])
  })

  it('donne au ticket créé ensuite le numéro qui suit le plus grand importé', async () => {
    const workflow = await get<{ types: { id: string; name: string }[] }>('/workflow')
    const typeId = workflow.types.find((entry) => entry.name === 'Bug')?.id

    const first = await send(context, admin, 'post', `${base}/issues`, {
      typeId,
      title: 'Premier ticket neuf',
    })
    const second = await send(context, admin, 'post', `${base}/issues`, {
      typeId,
      title: 'Second ticket neuf',
      parentId: (await get<IssueBody>('/issues/1')).id,
    })

    expect(first.status).toBe(201)
    const ranks = await h.prisma.issue.findMany({
      where: { projectId: base.split('/').pop() },
      select: { number: true, rank: true },
    })
    const created = ranks.find((row) => row.number === 8)?.rank ?? ''
    expect(ranks.filter((row) => row.number < 8).every((row) => row.rank < created)).toBe(true)
    expect(first.body).toMatchObject({ number: 8, key: 'ORC-8' })
    expect(second.status).toBe(201)
    expect(second.body).toMatchObject({ number: 9, parent: { key: 'ORC-1' } })
    expect(await search('neuf')).toEqual(expect.arrayContaining(['ORC-8', 'ORC-9']))
  })

  it("garde la règle d'un seul niveau de parent sur les tickets importés", async () => {
    const epic = (await get<IssueBody>('/issues/1')).id
    const task = await get<IssueBody>('/issues/7')
    const nested = await send(context, admin, 'patch', `${base}/issues/2`, {
      version: (await get<IssueBody>('/issues/2')).version,
      parentId: (await get<IssueBody>('/issues/7')).id,
    })

    expect(nested.status).toBe(409)
    expect(nested.body).toMatchObject({ reason: 'invalid_parent' })
    expect(task.parent).toMatchObject({ key: 'ORC-1' })
    expect(epic).toBeTruthy()
  })
})
