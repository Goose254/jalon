import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, history, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@bulk.example.test'

type Outcome = { id: string; key: string | null; status: string; reason: string | null }

describe('actions en lot sur les tickets', () => {
  let context: AccountsContext
  let world: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
  })

  afterEach(async () => {
    await purgeTickets(context, SUFFIX, ['BLK'])
    await purgeTickets(context, SUFFIX.replace('@', '2@'), ['BLC'])
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (count = 3): Promise<string[]> => {
    world = await seedTicketWorld(context, SUFFIX, 'BLK')
    const ids: string[] = []
    for (let index = 1; index <= count; index += 1) {
      ids.push((await ticket(context, world, { title: `Ticket ${index}` })).id)
    }

    return ids
  }
  const bulk = (body: object, who = world.lead) =>
    send(context, who, 'post', `${world.base}/issues/bulk`, body)
  const read = async (number: number) =>
    (await send(context, world.lead, 'get', `${world.base}/issues/${number}`)).body

  it("applique l'action ticket par ticket et rend une issue par ticket", async () => {
    const ids = await seed()

    const response = await bulk({
      ids,
      action: { kind: 'assignee', assigneeId: world.member.id },
    })

    expect(response.status).toBe(200)
    expect(response.body.summary).toEqual({ done: 3, skipped: 0, failed: 0 })
    expect(response.body.results.map((entry: Outcome) => entry.key)).toEqual([
      'BLK-1',
      'BLK-2',
      'BLK-3',
    ])
    expect((await read(2)).assignee.id).toBe(world.member.id)
    expect((await history(context, world, 2)).map((row) => row.field)).toContain('assignee')
    expect(
      await context.prisma.auditEvent.count({
        where: { action: 'issue.bulk', targetId: world.projectId },
      }),
    ).toBe(1)
  })

  it("ne prévient qu'une fois chaque compte pour tout le lot", async () => {
    const ids = await seed(4)

    await bulk({ ids, action: { kind: 'assignee', assigneeId: world.otherMember.id } })

    const received = await context.prisma.notification.findMany({
      where: { recipientId: world.otherMember.id },
    })
    expect(received).toHaveLength(1)
    expect(received[0]?.kind).toBe('assigned')
  })

  it('change le statut par la transition ordinaire, avec un aperçu qui dit ce qui sera ignoré', async () => {
    const ids = await seed()
    const workflow = (await send(context, world.admin, 'get', `${world.base}/workflow`)).body
    const adminRole = await context.prisma.role.findUniqueOrThrow({
      where: { slug: 'project-admin' },
    })
    for (const item of workflow.transitions) {
      await send(context, world.admin, 'delete', `${world.base}/workflow/transitions/${item.id}`)
    }
    await send(context, world.admin, 'post', `${world.base}/workflow/transitions`, {
      name: 'Avancer',
      fromStatusId: world.statuses['À faire'],
      toStatusId: world.statuses['En cours'],
      roleIds: [],
    })
    await send(context, world.admin, 'post', `${world.base}/workflow/transitions`, {
      name: 'Terminer',
      fromStatusId: world.statuses['En cours'],
      toStatusId: world.statuses['Terminé'],
      roleIds: [adminRole.id],
    })
    // Le deuxième ticket est déjà en cours : lui seul peut être terminé, et par un administrateur seulement.
    await send(context, world.admin, 'post', `${world.base}/issues/bulk`, {
      ids: [ids[1]],
      action: { kind: 'status', statusId: world.statuses['En cours'] },
    })
    const body = { ids, action: { kind: 'status', statusId: world.statuses['Terminé'] } }

    const dry = await bulk({ ...body, dryRun: true }, world.member)
    const real = await bulk(body, world.member)
    const byAdmin = await bulk(body, world.admin)

    expect(
      dry.body.results.map((entry: Outcome) => [entry.key, entry.status, entry.reason]),
    ).toEqual([
      ['BLK-1', 'skipped', 'transition_not_allowed'],
      ['BLK-2', 'skipped', 'transition_not_allowed'],
      ['BLK-3', 'skipped', 'transition_not_allowed'],
    ])
    expect(real.body.summary).toEqual({ done: 0, skipped: 3, failed: 0 })
    expect(byAdmin.body.results.map((entry: Outcome) => [entry.key, entry.status])).toEqual([
      ['BLK-1', 'skipped'],
      ['BLK-2', 'done'],
      ['BLK-3', 'skipped'],
    ])
    expect((await read(2)).status.name).toBe('Terminé')
    expect((await read(1)).status.name).toBe('À faire')
  })

  it('un aperçu ne change rien ; un ticket déjà dans le statut est ignoré avec sa raison', async () => {
    const ids = await seed(2)
    const target = { kind: 'status', statusId: world.statuses['En cours'] }

    const dry = await bulk({ ids, action: target, dryRun: true })
    const unchanged = (await read(1)).status.name
    await bulk({ ids: [ids[0]], action: target })
    const again = await bulk({ ids, action: target })

    expect(dry.body.summary.done).toBe(2)
    expect(unchanged).toBe('À faire')
    expect(again.body.results.map((entry: Outcome) => [entry.status, entry.reason])).toEqual([
      ['skipped', 'unchanged'],
      ['done', null],
    ])
  })

  it('un parent qui a des sous-tâches ouvertes est ignoré pour le statut terminé, sauf confirmation', async () => {
    const ids = await seed(1)
    await createIssue(context, world, world.lead, {
      typeId: world.types['Sous-tâche'],
      parentId: ids[0],
      title: 'Sous',
    })
    const target = { kind: 'status', statusId: world.statuses['Terminé'] }

    const refused = await bulk({ ids, action: target })
    const confirmed = await bulk({ ids, action: { ...target, confirmSubtasks: true } })

    expect(refused.body.results[0]).toMatchObject({
      status: 'skipped',
      reason: 'subtasks_not_done',
    })
    expect(confirmed.body.summary.done).toBe(1)
    expect((await read(2)).status.name).toBe('Terminé')
  })

  it("respecte les droits de chaque ticket : un membre ne désigne pas un autre responsable, il s'assigne ses tickets", async () => {
    const ids = await seed(2)

    const others = await bulk(
      { ids, action: { kind: 'assignee', assigneeId: world.otherMember.id } },
      world.member,
    )
    const own = await bulk(
      { ids: [ids[0]], action: { kind: 'assignee', assigneeId: world.member.id } },
      world.member,
    )

    expect(others.body.results.map((entry: Outcome) => [entry.status, entry.reason])).toEqual([
      ['skipped', 'forbidden'],
      ['skipped', 'forbidden'],
    ])
    expect(own.body.results).toHaveLength(1)
  })

  it('rapporte comme introuvable tout identifiant que le projet ne contient pas, sans le distinguer', async () => {
    const ids = await seed(1)
    const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'BLC')
    const foreign = await createIssue(context, other, other.lead)
    const unknown = '00000000-0000-7000-8000-000000000009'

    const response = await bulk({
      ids: [ids[0], foreign.body.id, unknown],
      action: { kind: 'priority', priority: 'high' },
    })

    expect(
      response.body.results.map((entry: Outcome) => [entry.status, entry.reason, entry.key]),
    ).toEqual([
      ['done', null, 'BLK-1'],
      ['skipped', 'not_found', null],
      ['skipped', 'not_found', null],
    ])
    expect((await send(context, other.lead, 'get', `${other.base}/issues/1`)).body.priority).toBe(
      'medium',
    )
  })

  it('refuse un lot de plus de 200 identifiants, sans identifiant ni filtre, ou avec les deux', async () => {
    const ids = await seed(1)
    const many = Array.from(
      { length: 201 },
      (_, index) => `00000000-0000-7000-8000-${String(index).padStart(12, '0')}`,
    )
    const action = { kind: 'priority', priority: 'low' }

    const tooMany = await bulk({ ids: many, action })
    const neither = await bulk({ action })
    const both = await bulk({ ids, filter: {}, action })
    const empty = await bulk({ ids: [], action })

    expect([tooMany.status, neither.status, both.status, empty.status]).toEqual([
      400, 400, 400, 400,
    ])
  })

  it('agit sur ce qu un filtre retient, et refuse un filtre qui dépasse 200 tickets', async () => {
    await seed(3)
    const bug = await ticket(context, world, { typeId: world.types['Bug'], title: 'Bug' })

    const filtered = await bulk({
      filter: { type: [world.types['Bug']] },
      action: { kind: 'priority', priority: 'highest' },
    })
    const status = await context.prisma.issueStatus.findFirstOrThrow({
      where: { projectId: world.projectId, category: 'todo' },
    })
    const type = await context.prisma.issueType.findFirstOrThrow({
      where: { projectId: world.projectId, name: 'Tâche' },
    })
    await context.prisma.issue.createMany({
      data: Array.from({ length: 201 }, (_, index) => ({
        projectId: world.projectId,
        number: 1000 + index,
        typeId: type.id,
        statusId: status.id,
        title: `Masse ${index}`,
      })),
    })
    const tooMany = await bulk({ filter: {}, action: { kind: 'priority', priority: 'low' } })

    expect(filtered.body.results.map((entry: Outcome) => entry.id)).toEqual([bug.id])
    expect((await read(bug.number)).priority).toBe('highest')
    expect(tooMany.status).toBe(409)
    expect(tooMany.body.reason).toBe('bulk_too_large')
  })

  it("une version périmée donnée par l'appelant met le ticket en échec, les autres passent", async () => {
    const ids = await seed(2)
    await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
      version: 1,
      title: 'Changé',
    })

    const response = await bulk({
      ids,
      versions: { [ids[0] as string]: 1, [ids[1] as string]: 1 },
      action: { kind: 'priority', priority: 'high' },
    })

    expect(response.body.results.map((entry: Outcome) => [entry.status, entry.reason])).toEqual([
      ['failed', 'stale'],
      ['done', null],
    ])
  })

  it('ajoute et retire des étiquettes ; ce qui ne change rien est ignoré', async () => {
    const ids = await seed(2)
    await send(context, world.lead, 'patch', `${world.base}/issues/1`, {
      version: 1,
      labels: ['front', 'api'],
    })

    const added = await bulk({
      ids,
      action: { kind: 'labels', add: ['Urgent', 'API'], remove: ['front'] },
    })
    const again = await bulk({
      ids,
      action: { kind: 'labels', add: ['urgent'], remove: ['front'] },
    })

    expect(added.body.summary.done).toBe(2)
    expect((await read(1)).labels).toEqual(['api', 'Urgent'])
    expect((await read(2)).labels).toEqual(['api', 'Urgent'])
    expect(again.body.results.map((entry: Outcome) => entry.reason)).toEqual([
      'unchanged',
      'unchanged',
    ])
  })

  it('change le sprint, la version et l epic, et les retire par null', async () => {
    const ids = await seed(2)
    await enableSprints(context, world)
    const planned = await sprint(context, world, 'Sprint A')
    const version = (
      await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
    ).body
    const epic = await ticket(context, world, { typeId: world.types['Epic'] })

    const sprints = await bulk({ ids, action: { kind: 'sprint', sprintId: planned.id } })
    const versions = await bulk({ ids, action: { kind: 'version', versionId: version.id } })
    const epics = await bulk({ ids, action: { kind: 'epic', epicId: epic.id } })

    expect([sprints, versions, epics].map((entry) => entry.body.summary.done)).toEqual([2, 2, 2])
    expect(await read(1)).toMatchObject({
      sprint: { name: 'Sprint A' },
      fixVersion: { name: 'v1' },
      parent: { key: 'BLK-3' },
    })
    const cleared = await bulk({ ids, action: { kind: 'sprint', sprintId: null } })
    expect(cleared.body.summary.done).toBe(2)
    expect((await read(1)).sprint).toBeNull()
  })

  it('supprime avec le droit, ignore sans lui, et laisse un parent qui a des sous-tâches', async () => {
    const ids = await seed(3)
    await createIssue(context, world, world.lead, {
      typeId: world.types['Sous-tâche'],
      parentId: ids[2],
      title: 'Sous',
    })

    const noRight = await bulk({ ids: [ids[0]], action: { kind: 'delete' } })
    const response = await bulk({ ids: [ids[1], ids[2]], action: { kind: 'delete' } }, world.admin)

    expect(noRight.body.results[0]).toMatchObject({ status: 'skipped', reason: 'forbidden' })
    expect(response.body.results.map((entry: Outcome) => [entry.status, entry.reason])).toEqual([
      ['done', null],
      ['skipped', 'has_subtasks'],
    ])
    expect((await send(context, world.lead, 'get', `${world.base}/issues/2`)).status).toBe(404)
  })

  it('suit et cesse de suivre ; un ticket déjà dans cet état est ignoré', async () => {
    const ids = await seed(2)

    const first = await bulk({ ids: [ids[0]], action: { kind: 'watch' } }, world.member)
    const second = await bulk({ ids, action: { kind: 'watch' } }, world.member)
    const stop = await bulk({ ids, action: { kind: 'unwatch' } }, world.member)

    expect(first.body.summary.done).toBe(1)
    expect(second.body.results.map((entry: Outcome) => entry.reason)).toEqual(['unchanged', null])
    expect(stop.body.summary.done).toBe(2)
    expect(await context.prisma.issueWatcher.count({ where: { userId: world.member.id } })).toBe(0)
  })

  it('un lecteur a 200 avec des tickets ignorés (aucune écriture), un inconnu du projet 404', async () => {
    const ids = await seed(1)

    const viewer = await bulk({ ids, action: { kind: 'priority', priority: 'low' } }, world.viewer)
    const outsider = await bulk(
      { ids, action: { kind: 'priority', priority: 'low' } },
      world.outsider,
    )

    expect(viewer.body.results[0]).toMatchObject({ status: 'skipped', reason: 'forbidden' })
    expect(outsider.status).toBe(404)
  })

  it('« tous les résultats » du backlog : le filtre de groupe vise les tickets du backlog, ni epics, ni terminés, ni sous-tâches, ni sprint ouvert', async () => {
    await seed(3)
    await enableSprints(context, world)
    const planned = await sprint(context, world, 'S1')
    const inSprint = await ticket(context, world, { title: 'Au sprint', sprintId: planned.id })
    await ticket(context, world, { title: 'Epic', typeId: world.types['Epic'] })
    const parent = await ticket(context, world, { title: 'Parent' })
    await ticket(context, world, {
      title: 'Sous',
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
    })
    const finished = await ticket(context, world, { title: 'Fini' })
    await context.prisma.issue.update({
      where: { id: finished.id },
      data: { statusId: world.statuses['Terminé'] },
    })

    const group = await bulk({
      filter: { backlog: 'backlog' },
      action: { kind: 'priority', priority: 'high' },
    })
    const sprintGroup = await bulk({
      filter: { backlog: planned.id },
      action: { kind: 'priority', priority: 'low' },
    })

    expect(group.body.results.map((entry: Outcome) => entry.key)).toEqual([
      'BLK-1',
      'BLK-2',
      'BLK-3',
      'BLK-6',
    ])
    expect(group.body.summary).toEqual({ done: 4, skipped: 0, failed: 0 })
    expect(sprintGroup.body.results.map((entry: Outcome) => entry.id)).toEqual([inSprint.id])
    const every = await bulk({
      filter: { backlog: 'all' },
      action: { kind: 'priority', priority: 'low' },
    })

    expect(every.body.results.map((entry: Outcome) => entry.key)).toEqual([
      'BLK-1',
      'BLK-2',
      'BLK-3',
      'BLK-4',
      'BLK-6',
    ])
    expect(
      (await bulk({ filter: { backlog: 'nimporte' }, action: { kind: 'watch' } })).status,
    ).toBe(400)
  })
})
