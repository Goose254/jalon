import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { MaintenanceRunner } from '../../src/maintenance/maintenance-runner.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, finish, readTicket, sprint, ticket } from '../support/planning.js'
import type { Ticket } from '../support/planning.js'
import { forgetReports } from '../support/reports.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@archive.example.test'
const KEYS = ['ARC']
const DAY_MS = 86_400_000

type Column = {
  status: { name: string }
  issues: { number: number }[]
  older: number
  total: number
}

describe('archivage des tickets terminés', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, KEYS)
    await flushTestValkey(context.valkey.client)
  })

  const issues = (query = '', who = world.admin) =>
    send(context, who, 'get', `${world.base}/issues${query === '' ? '' : `?${query}`}`)
  const numbers = (response: { body: { issues: { number: number }[] } }): number[] =>
    response.body.issues.map((issue) => issue.number).sort((a, b) => a - b)
  const archive = (number: number, who = world.lead) =>
    send(context, who, 'post', `${world.base}/issues/${number}/archive`, {})
  const restore = (number: number, who = world.lead) =>
    send(context, who, 'post', `${world.base}/issues/${number}/restore`, {})
  const done = async (body: Record<string, unknown> = {}): Promise<Ticket> => {
    const made = await ticket(context, world, body)
    await finish(context, world, made.number)

    return readTicket(context, world, made.number)
  }
  /** Date le passage au statut terminé dans le passé : la base directement, l'API ne date pas en arrière. */
  const backdate = async (issueId: string, days: number): Promise<void> => {
    const at = new Date(Date.now() - days * DAY_MS)
    await context.prisma.issueChange.updateMany({
      where: { issueId, field: 'status' },
      data: { createdAt: at },
    })
    await context.prisma.issue.update({
      where: { id: issueId },
      data: { createdAt: new Date(at.getTime() - DAY_MS) },
    })
  }
  const board = async (): Promise<{ columns: Column[]; doneWindowDays: number }> =>
    (await send(context, world.admin, 'get', `${world.base}/board`)).body
  const doneColumn = async (): Promise<Column> =>
    (await board()).columns.find((column) => column.status.name === 'Terminé') as Column

  it('archive à la main un ticket terminé : seuls les responsables et les administrateurs, jamais un ticket non terminé', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const open = await ticket(context, world, { title: 'Ouvert' })
    const finished = await done({ title: 'Fini' })

    expect((await archive(finished.number, world.member)).status).toBe(403)
    expect((await archive(finished.number, world.viewer)).status).toBe(403)
    expect((await archive(open.number)).body.reason).toBe('not_done')
    const archived = await archive(finished.number)

    expect(archived.status).toBe(200)
    expect(archived.body.archivedAt).not.toBeNull()
    expect(archived.body.archivedBy.id).toBe(world.lead.id)
    expect(archived.body.status.name).toBe('Terminé')
    expect((await archive(finished.number)).status).toBe(200)
    expect((await restore(open.number)).body.reason).toBe('not_archived')
    expect((await archive(finished.number, world.outsider)).status).toBe(404)
  })

  it('quitte le tableau et la liste par défaut, reste lisible par sa clé, dans la liste des archivés, la recherche et les exports', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const kept = await done({ title: 'Gardé' })
    const old = await done({ title: 'Archivé zèbre' })
    await archive(old.number)

    expect(numbers(await issues())).toEqual([kept.number])
    expect(numbers(await issues('archived=only'))).toEqual([old.number])
    expect(numbers(await issues('archived=all'))).toEqual([kept.number, old.number])
    expect((await issues('archived=oups')).status).toBe(400)
    expect((await doneColumn()).issues.map((card) => card.number)).toEqual([kept.number])
    const across = await send(context, world.admin, 'get', '/api/issues')
    expect(across.body.issues.map((issue: { key: string }) => issue.key)).toEqual(['ARC-1'])
    const read = await send(context, world.admin, 'get', `${world.base}/issues/${old.number}`)
    expect(read.body.archivedAt).not.toBeNull()
    expect((await send(context, world.admin, 'get', `/api/issues/ARC-${old.number}`)).status).toBe(
      200,
    )
    const found = await send(context, world.admin, 'get', '/api/search?q=zèbre')
    expect(found.body.results[0]).toMatchObject({ key: `ARC-${old.number}`, archived: true })
    const exported = (format: string) =>
      send(
        context,
        world.admin,
        'get',
        `${world.base}/exports/issues?format=${format}${format === 'json' ? '&archived=all' : ''}`,
      )
    expect(JSON.stringify((await exported('json')).body)).toContain('Archivé zèbre')
    const plain = await send(
      context,
      world.admin,
      'get',
      `${world.base}/exports/issues?format=json`,
    )
    expect(JSON.stringify(plain.body)).not.toContain('Archivé zèbre')
  })

  it('un ticket archivé est en lecture seule, commentaires compris, et se restaure dans son statut terminé', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const other = await ticket(context, world, { title: 'Autre' })
    const target = await done({ title: 'Cible' })
    const archived = (await archive(target.number)).body

    const edit = await send(
      context,
      world.admin,
      'patch',
      `${world.base}/issues/${target.number}`,
      {
        title: 'Changé',
        version: archived.version,
      },
    )
    const comment = await send(
      context,
      world.admin,
      'post',
      `${world.base}/issues/${target.number}/comments`,
      {
        body: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }],
        },
      },
    )
    const link = await send(
      context,
      world.admin,
      'post',
      `${world.base}/issues/${target.number}/links`,
      {
        type: 'relates',
        targetKey: `ARC-${other.number}`,
      },
    )
    const move = await send(context, world.admin, 'post', `${world.base}/board/move`, {
      issueId: target.id,
      version: archived.version,
      statusId: world.statuses['À faire'],
    })
    const delivered = await send(
      context,
      world.admin,
      'get',
      `${world.base}/issues/${target.number}/transitions`,
    )

    expect([edit.status, comment.status, link.status, move.status]).toEqual([409, 409, 409, 409])
    expect([edit.body.reason, comment.body.reason, link.body.reason, move.body.reason]).toEqual([
      'issue_archived',
      'issue_archived',
      'issue_archived',
      'issue_archived',
    ])
    expect(delivered.status).toBe(200)
    const linked = await send(
      context,
      world.admin,
      'post',
      `${world.base}/issues/${other.number}/links`,
      {
        type: 'relates',
        targetKey: `ARC-${target.number}`,
      },
    )
    expect(linked.status).toBe(201)
    expect(linked.body.issue.key).toBe(`ARC-${target.number}`)

    const restored = await restore(target.number)

    expect(restored.status).toBe(200)
    expect(restored.body.archivedAt).toBeNull()
    expect(restored.body.status.name).toBe('Terminé')
    expect((await doneColumn()).issues.map((card) => card.number)).toContain(target.number)
    const fields = (
      await send(context, world.admin, 'get', `${world.base}/issues/${target.number}/history`)
    ).body.changes.map((row: { field: string }) => row.field)
    expect(fields.filter((field: string) => field === 'archived')).toHaveLength(2)
  })

  it("les sous-tâches suivent leur parent : un parent à sous-tâche ouverte ne s'archive pas, une sous-tâche seule non plus", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const parent = await ticket(context, world, { title: 'Parent' })
    const subtask = await ticket(context, world, {
      title: 'Sous-tâche',
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
    })
    await finish(context, world, subtask.number)
    await finish(context, world, parent.number)
    await context.prisma.issue.updateMany({
      where: { id: subtask.id },
      data: { statusId: world.statuses['En cours'] },
    })

    expect((await archive(parent.number)).body.reason).toBe('has_open_subtasks')
    await context.prisma.issue.updateMany({
      where: { id: subtask.id },
      data: { statusId: world.statuses['Terminé'] },
    })
    expect((await archive(subtask.number)).body.reason).toBe('subtask_follows_parent')

    expect((await archive(parent.number)).status).toBe(200)
    expect(
      (await readTicket(context, world, subtask.number)) as unknown as {
        archivedAt: string | null
      },
    ).toMatchObject({
      archivedAt: expect.any(String),
    })
    expect((await restore(subtask.number)).body.reason).toBe('subtask_follows_parent')
    await restore(parent.number)
    expect(
      (
        (await readTicket(context, world, subtask.number)) as unknown as {
          archivedAt: string | null
        }
      ).archivedAt,
    ).toBeNull()
  })

  it("archive et restaure en lot par la même écriture, ticket par ticket, avec un seul événement d'audit", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const first = await done({ title: 'Un' })
    const second = await done({ title: 'Deux' })
    const open = await ticket(context, world, { title: 'Ouvert' })
    const bulk = (who: typeof world.lead, body: Record<string, unknown>) =>
      send(context, who, 'post', `${world.base}/issues/bulk`, body)

    const forbidden = await bulk(world.member, { ids: [first.id], action: { kind: 'archive' } })
    const run = await bulk(world.lead, {
      ids: [first.id, second.id, open.id],
      action: { kind: 'archive' },
    })

    expect(forbidden.body.results[0]).toMatchObject({ status: 'skipped', reason: 'forbidden' })
    expect(run.body.summary).toEqual({ done: 2, skipped: 1, failed: 0 })
    expect(run.body.results[2]).toMatchObject({ key: 'ARC-3', reason: 'not_done' })
    expect(numbers(await issues('archived=only'))).toEqual([first.number, second.number])
    const again = await bulk(world.lead, { ids: [first.id], action: { kind: 'archive' } })
    expect(again.body.results[0]).toMatchObject({ status: 'skipped', reason: 'unchanged' })
    const edit = await bulk(world.lead, {
      ids: [first.id],
      action: { kind: 'priority', priority: 'high' },
    })
    expect(edit.body.results[0]).toMatchObject({ status: 'skipped', reason: 'issue_archived' })

    const back = await bulk(world.lead, {
      filter: { archived: 'only' },
      action: { kind: 'restore' },
    })

    expect(back.body.summary).toEqual({ done: 2, skipped: 0, failed: 0 })
    expect(numbers(await issues('archived=only'))).toEqual([])
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'issue.bulk', targetId: world.projectId },
      }),
    ).toBe(5)
  })

  it("archive les tickets terminés depuis plus longtemps que la fenêtre, d'une colonne, avec un compte", async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, { days: 14 })
    const recent = await done({ title: 'Récent' })
    const olds = [await done({ title: 'Ancien 1' }), await done({ title: 'Ancien 2' })]
    for (const old of olds) {
      await backdate(old.id, 20)
    }

    const before = await doneColumn()
    expect(before.issues.map((card) => card.number)).toEqual([recent.number])
    expect(before.older).toBe(2)
    const view = await board()
    expect(view.doneWindowDays).toBe(14)
    const forbidden = await send(
      context,
      world.member,
      'post',
      `${world.base}/issues/bulk/archive-done`,
      {},
    )
    expect(forbidden.status).toBe(403)

    const run = await send(context, world.lead, 'post', `${world.base}/issues/bulk/archive-done`, {
      days: 15,
      statusId: world.statuses['Terminé'],
    })

    expect(run.body).toEqual({ archived: 2 })
    expect(numbers(await issues('archived=only'))).toEqual(olds.map((old) => old.number))
    expect(numbers(await issues())).toEqual([recent.number])
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'issue.archive_done', targetId: world.projectId },
      }),
    ).toBe(1)
  })

  it('la colonne terminée ne montre que le récent, compte le reste et le liste par le filtre doneBefore ; le sprint actif montre tout', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const set = await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, {
      days: null,
    })
    expect(set.status).toBe(204)
    const recent = await done({ title: 'Récent' })
    const old = await done({ title: 'Ancien' })
    await backdate(old.id, 20)

    const view = await board()
    const column = view.columns.find((entry) => entry.status.name === 'Terminé') as Column

    expect(view.doneWindowDays).toBe(14)
    expect(column.issues.map((card) => card.number)).toEqual([recent.number])
    expect(column).toMatchObject({ older: 1, total: 1 })
    const cutoff = (await send(context, world.admin, 'get', `${world.base}/board`)).body
      .doneBefore as string
    const listed = await issues(`category=done&doneBefore=${cutoff}`)
    expect(numbers(listed)).toEqual([old.number])

    await enableSprints(context, world)
    const active = await sprint(context, world, 'S1')
    const inSprint = await ticket(context, world, { title: 'Dans le sprint', sprintId: active.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${active.id}/start`, {
      startDate: '2026-11-02',
      endDate: '2026-12-30',
    })
    await finish(context, world, inSprint.number)
    await backdate(inSprint.id, 40)

    const shown = (await board()).columns.find((entry) => entry.status.name === 'Terminé') as Column
    expect(shown.issues.map((card) => card.number)).toEqual([inSprint.number])
    expect(shown.older).toBe(0)
  })

  it('le réglage vaut 30 jours pour un projet neuf, change par qui gère le workflow, refuse une autre valeur', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    const workflow = async () =>
      (await send(context, world.viewer, 'get', `${world.base}/workflow`)).body.autoArchiveDays
    const put = (who: typeof world.admin, days: unknown) =>
      send(context, who, 'put', `${world.base}/workflow/auto-archive`, { days })

    expect(await workflow()).toBe(30)
    expect((await put(world.admin, 7)).status).toBe(204)
    expect(await workflow()).toBe(7)
    expect((await put(world.admin, 15)).status).toBe(400)
    expect((await put(world.lead, 14)).status).toBe(403)
    expect((await put(world.outsider, 14)).status).toBe(404)
    expect((await put(world.admin, null)).status).toBe(204)
    expect(await workflow()).toBeNull()
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'workflow.auto_archive', targetId: world.projectId },
      }),
    ).toBe(2)
  })

  it('la tâche quotidienne archive selon le réglage, sans toucher sprint actif, sous-tâche ouverte, epic ni récent, avec un événement et sans notification', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, { days: 7 })
    const old = await done({ title: 'Ancien' })
    const recent = await done({ title: 'Récent' })
    const epic = await done({ title: 'Epic', typeId: world.types['Epic'] })
    const parent = await ticket(context, world, { title: 'Parent ouvert' })
    const child = await ticket(context, world, {
      title: 'Enfant',
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
    })
    await context.prisma.issue.update({
      where: { id: parent.id },
      data: { statusId: world.statuses['Terminé'] },
    })
    await context.prisma.issue.update({
      where: { id: child.id },
      data: { statusId: world.statuses['En cours'] },
    })
    await enableSprints(context, world)
    const active = await sprint(context, world, 'S1')
    const inSprint = await ticket(context, world, { title: 'Sprint', sprintId: active.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${active.id}/start`, {
      startDate: '2026-11-02',
      endDate: '2026-12-30',
    })
    await finish(context, world, inSprint.number)
    for (const entry of [old, epic, parent, inSprint]) {
      await backdate(entry.id, 10)
    }
    const notifications = await context.prisma.notification.count({
      where: { issue: { projectId: world.projectId } },
    })

    const result = await context.app
      .get(MaintenanceRunner, { strict: false })
      .runJob('issues.auto-archive')

    expect(result).toMatchObject({ status: 'ok' })
    expect(numbers(await issues('archived=only'))).toEqual([old.number])
    expect(numbers(await issues())).toContain(recent.number)
    expect(numbers(await issues())).toEqual(
      expect.arrayContaining([epic.number, parent.number, inSprint.number]),
    )
    const audit = await context.prisma.auditEvent.findMany({
      where: { action: 'issue.auto_archive', targetId: world.projectId },
    })
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ actorId: null, data: { days: 7, count: 1 } })
    expect(
      await context.prisma.notification.count({ where: { issue: { projectId: world.projectId } } }),
    ).toBe(notifications)
    const history = await send(
      context,
      world.admin,
      'get',
      `${world.base}/issues/${old.number}/history`,
    )
    expect(history.body.changes.at(-1)).toMatchObject({ field: 'archived', actor: null })
    // Un projet sans réglage n'archive rien.
    await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, { days: null })
    await restore(old.number)
    await context.app.get(MaintenanceRunner, { strict: false }).runJob('issues.auto-archive')
    expect(numbers(await issues('archived=only'))).toEqual([])
  })

  it('la tâche travaille par lots bornés : un passage laisse le reste au suivant', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    await send(context, world.admin, 'put', `${world.base}/workflow/auto-archive`, { days: 7 })
    const old = new Date(Date.now() - 30 * DAY_MS)
    await context.prisma.issue.createMany({
      data: Array.from({ length: 1100 }, (_, index) => ({
        projectId: world.projectId,
        number: 1000 + index,
        typeId: world.types['Tâche'],
        statusId: world.statuses['Terminé'],
        title: `Ancien ${String(index)}`,
        createdAt: old,
      })),
    })
    const runner = context.app.get(MaintenanceRunner, { strict: false })

    const first = await runner.runJob('issues.auto-archive')
    const second = await runner.runJob('issues.auto-archive')

    expect(first).toMatchObject({ status: 'ok', count: 1000 })
    expect(second).toMatchObject({ status: 'ok', count: 100 })
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'issue.auto_archive', targetId: world.projectId },
      }),
    ).toBe(2)
  })

  it('les rapports ne changent pas : un ticket archivé compte encore dans les sprints passés, la vélocité, le flux, les epics et les versions', async () => {
    world = await seedTicketWorld(context, SUFFIX, 'ARC')
    await enableSprints(context, world)
    const closed = await sprint(context, world, 'S1')
    const epic = await ticket(context, world, { title: 'Epic', typeId: world.types['Epic'] })
    const release = (
      await send(context, world.lead, 'post', `${world.base}/versions`, {
        name: '1.0',
        startDate: '2026-11-02',
      })
    ).body
    const first = await ticket(context, world, {
      title: 'A',
      points: 5,
      sprintId: closed.id,
      parentId: epic.id,
      fixVersionId: release.id,
    })
    const second = await ticket(context, world, { title: 'B', points: 3, sprintId: closed.id })
    await send(context, world.lead, 'post', `${world.base}/sprints/${closed.id}/start`, {
      startDate: '2026-11-02',
      endDate: '2026-12-02',
    })
    await finish(context, world, first.number)
    await finish(context, world, second.number)
    await send(context, world.lead, 'post', `${world.base}/sprints/${closed.id}/complete`, {
      moveTo: 'backlog',
    })
    const paths = [
      `/reports/velocity`,
      `/reports/cumulative-flow?from=2026-11-01&to=2026-12-31`,
      `/reports/cycle-time`,
      `/sprints/${closed.id}/report`,
      `/epics`,
      `/versions/${release.id}/summary`,
    ]
    const read = async (): Promise<unknown[]> => {
      await forgetReports(context)

      return Promise.all(
        paths.map(
          async (path) => (await send(context, world.admin, 'get', `${world.base}${path}`)).body,
        ),
      )
    }
    const before = await read()
    await archive(first.number)
    await archive(second.number)

    expect(numbers(await issues())).toEqual([epic.number])
    expect(await read()).toEqual(before)
  })
})

describe('archivage : tickets créés directement', () => {
  it('ne crée pas de ticket archivé par défaut', async () => {
    const context = await createAccountsApp()
    try {
      const world = await seedTicketWorld(context, '@archive2.example.test', 'ARD')
      const made = await createIssue(context, world, world.admin, { title: 'Neuf' })

      expect(made.body.archivedAt).toBeNull()
    } finally {
      await purgeTickets(context, '@archive2.example.test', ['ARD'])
      await context.app.close()
    }
  })
})
