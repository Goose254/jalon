import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { enableSprints, history, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@subtasks.example.test'
const KEYS = ['SUB', 'SUC']

describe('sous-tâches', () => {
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

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'SUB')
  }
  const issuePath = (number: number, suffix = ''): string =>
    `${world.base}/issues/${number}${suffix}`
  const subtask = (parentId: string, body: Record<string, unknown> = {}) =>
    createIssue(context, world, world.lead, {
      typeId: world.types['Sous-tâche'],
      title: 'Une sous-tâche',
      parentId,
      ...body,
    })
  const get = async (number: number) =>
    (await send(context, world.lead, 'get', issuePath(number))).body
  const list = async (query = ''): Promise<string[]> =>
    (
      (await send(context, world.lead, 'get', `${world.base}/issues?sort=number&order=asc${query}`))
        .body.issues as { key: string }[]
    ).map((issue) => issue.key)
  const transition = async (number: number, status: string, extra: object = {}) => {
    const current = await get(number)
    const available = (await send(context, world.lead, 'get', issuePath(number, '/transitions')))
      .body.transitions as { id: string; toStatus: { name: string } }[]

    return send(context, world.lead, 'post', issuePath(number, '/transitions'), {
      transitionId: available.find((item) => item.toStatus.name === status)?.id,
      version: current.version,
      ...extra,
    })
  }

  describe('structure', () => {
    it('un projet a un type sous-tâche ; une sous-tâche a un parent ordinaire qui la compte', async () => {
      await seed()
      const parent = await ticket(context, world)

      const child = await subtask(parent.id)

      expect(child.status).toBe(201)
      expect(child.body).toMatchObject({
        key: 'SUB-2',
        type: { name: 'Sous-tâche', isSubtask: true },
        parent: { key: 'SUB-1' },
      })
      expect(await get(1)).toMatchObject({ subtaskCount: 1, subtaskDone: 0, childCount: 1 })
    })

    it("refuse une sous-tâche sans parent, sous un epic, sous une sous-tâche ou sous un ticket d'un autre projet", async () => {
      await seed()
      const epic = await ticket(context, world, { typeId: world.types['Epic'] })
      const parent = await ticket(context, world)
      const child = await subtask(parent.id)
      const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'SUC')
      const foreign = await createIssue(context, other, other.lead)

      const orphan = await createIssue(context, world, world.lead, {
        typeId: world.types['Sous-tâche'],
      })
      const underEpic = await subtask(epic.id)
      const underSubtask = await subtask(child.body.id)
      const abroad = await subtask(foreign.body.id)

      expect(orphan.body.reason).toBe('subtask_needs_parent')
      expect(underEpic.body.reason).toBe('invalid_parent')
      expect(underSubtask.body.reason).toBe('invalid_parent')
      expect(abroad.status).toBe(400)
    })

    it("accepte deux niveaux sous un epic : une story sous l'epic, une sous-tâche sous la story", async () => {
      await seed()
      const epic = await ticket(context, world, { typeId: world.types['Epic'] })
      const story = await ticket(context, world, {
        typeId: world.types['Story'],
        parentId: epic.id,
      })

      const child = await subtask(story.id)
      const epicUnderStory = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        parentId: story.id,
      })

      expect(child.status).toBe(201)
      expect(epicUnderStory.status).toBe(409)
      expect(await get(2)).toMatchObject({ parent: { key: 'SUB-1' }, subtaskCount: 1 })
    })

    it("un ticket qui a des sous-tâches ne devient pas un epic, et une sous-tâche n'a pas de sous-tâche", async () => {
      await seed()
      const parent = await ticket(context, world)
      const child = await subtask(parent.id)

      const toEpic = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        typeId: world.types['Epic'],
      })
      const nested = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        typeId: world.types['Sous-tâche'],
        parentId: child.body.id,
      })

      expect(toEpic.body.reason).toBe('has_subtasks')
      expect(nested.status).toBe(409)
    })

    it('un type sous-tâche se règle dans le workflow, sans toucher à un type déjà utilisé', async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)
      const types = `${world.base}/workflow/types`

      const created = await send(context, world.admin, 'post', types, {
        name: 'Tâche technique',
        isSubtask: true,
      })
      const both = await send(context, world.admin, 'post', types, {
        name: 'Les deux',
        isEpic: true,
        isSubtask: true,
      })
      const renamed = await send(
        context,
        world.admin,
        'patch',
        `${types}/${world.types['Sous-tâche']}`,
        {
          name: 'Étape',
        },
      )
      const inUse = await send(
        context,
        world.admin,
        'patch',
        `${types}/${world.types['Sous-tâche']}`,
        {
          isSubtask: false,
        },
      )

      expect(created.status).toBe(201)
      expect(created.body.isSubtask).toBe(true)
      expect(both.status).toBe(400)
      expect(renamed.body.name).toBe('Étape')
      expect(inUse.body.reason).toBe('type_in_use')
    })
  })

  describe('conversion', () => {
    it('convertit un ticket en sous-tâche en choisissant le parent, et revient en arrière, par la modification ordinaire', async () => {
      await seed()
      const parent = await ticket(context, world)
      await ticket(context, world)

      const into = await send(context, world.lead, 'patch', issuePath(2), {
        version: 1,
        typeId: world.types['Sous-tâche'],
        parentId: parent.id,
      })
      const back = await send(context, world.lead, 'patch', issuePath(2), {
        version: 2,
        typeId: world.types['Tâche'],
        parentId: null,
      })
      const withoutParent = await send(context, world.lead, 'patch', issuePath(2), {
        version: 3,
        typeId: world.types['Sous-tâche'],
      })

      expect(into.status).toBe(200)
      expect(into.body).toMatchObject({ type: { isSubtask: true }, parent: { key: 'SUB-1' } })
      expect(back.status).toBe(200)
      expect(back.body.parent).toBeNull()
      expect(withoutParent.body.reason).toBe('subtask_needs_parent')
      expect((await history(context, world, 2)).map((row) => row.field)).toEqual(
        expect.arrayContaining(['type', 'parent']),
      )
    })

    it('un ticket qui a des enfants ne devient pas une sous-tâche', async () => {
      await seed()
      const epic = await ticket(context, world, { typeId: world.types['Epic'] })
      const other = await ticket(context, world)
      await ticket(context, world, { parentId: epic.id })

      const converted = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        typeId: world.types['Sous-tâche'],
        parentId: other.id,
      })

      expect(converted.status).toBe(409)
    })
  })

  describe('listes et vues', () => {
    it('la liste masque les sous-tâches par défaut, les compte sur le parent et les rend à la demande', async () => {
      await seed()
      const parent = await ticket(context, world)
      await ticket(context, world)
      const child = await subtask(parent.id)
      await subtask(parent.id, { title: 'Autre' })

      expect(await list()).toEqual(['SUB-1', 'SUB-2'])
      expect(await list('&subtasks=true')).toEqual(['SUB-1', 'SUB-2', 'SUB-3', 'SUB-4'])
      expect(await list(`&parent=${parent.id}`)).toEqual(['SUB-3', 'SUB-4'])
      expect(await list('&hasSubtasks=true')).toEqual(['SUB-1'])
      expect(await list('&hasSubtasks=false')).toEqual(['SUB-2'])
      expect(await list(`&type=${world.types['Sous-tâche']}`)).toEqual(['SUB-3', 'SUB-4'])
      expect(child.body.parent.key).toBe('SUB-1')
      expect(await get(1)).toMatchObject({ subtaskCount: 2 })
    })

    it('la liste inter-projets et le tableau suivent la même règle', async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)

      const across = (await send(context, world.lead, 'get', '/api/issues')).body.issues as {
        key: string
      }[]
      const acrossAll = (await send(context, world.lead, 'get', '/api/issues?subtasks=true')).body
        .issues as { key: string }[]

      expect(across.map((issue) => issue.key)).toEqual(['SUB-1'])
      expect(acrossAll.map((issue) => issue.key).sort()).toEqual(['SUB-1', 'SUB-2'])
    })

    it("le backlog n'a pas de ligne pour une sous-tâche ; le tableau la montre sous son parent ou en carte", async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)

      const backlog = await send(context, world.lead, 'get', `${world.base}/backlog`)
      const board = await send(context, world.lead, 'get', `${world.base}/board`)
      const cards = await send(context, world.lead, 'get', `${world.base}/board?subtasks=true`)
      const keys = (view: { body: { columns: { issues: { key: string }[] }[] } }) =>
        view.body.columns.flatMap((column) => column.issues.map((issue) => issue.key))

      expect(backlog.body.groups[0].issues.map((issue: { key: string }) => issue.key)).toEqual([
        'SUB-1',
      ])
      expect(backlog.body.groups[0].total).toBe(1)
      expect(keys(board)).toEqual(['SUB-1'])
      expect(board.body.columns[0].issues[0]).toMatchObject({ subtaskCount: 1, subtaskDone: 0 })
      expect(keys(cards).sort()).toEqual(['SUB-1', 'SUB-2'])
    })
  })

  describe('statut du parent', () => {
    it('refuse le statut terminé tant qu une sous-tâche ne l est pas, avec ce qu il faut pour confirmer', async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)
      await subtask(parent.id)

      const refused = await transition(1, 'Terminé')

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({
        reason: 'subtasks_not_done',
        openSubtasks: 2,
        cascade: true,
        target: { name: 'Terminé' },
      })
      expect((await get(1)).status.name).toBe('À faire')
    })

    it('avec la confirmation, passe aussi les sous-tâches ouvertes, chacune avec son historique', async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)
      await subtask(parent.id)

      const done = await transition(1, 'Terminé', { confirmSubtasks: true })

      expect(done.status).toBe(200)
      expect((await get(2)).status.name).toBe('Terminé')
      expect((await get(3)).status.name).toBe('Terminé')
      expect(await get(1)).toMatchObject({ subtaskCount: 2, subtaskDone: 2 })
      expect(
        (await history(context, world, 2)).filter((row) => row.field === 'status'),
      ).toHaveLength(1)
    })

    it("n'a pas de confirmation possible quand le workflow l'interdit pour une sous-tâche, et le dit", async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)
      const workflow = (await send(context, world.admin, 'get', `${world.base}/workflow`)).body
      for (const item of workflow.transitions) {
        await send(context, world.admin, 'delete', `${world.base}/workflow/transitions/${item.id}`)
      }
      const adminRole = await context.prisma.role.findUniqueOrThrow({
        where: { slug: 'project-admin' },
      })
      const open = (from: string, to: string, roleIds: string[] = []) =>
        send(context, world.admin, 'post', `${world.base}/workflow/transitions`, {
          name: 'Passage',
          fromStatusId: world.statuses[from as 'À faire'],
          toStatusId: world.statuses[to as 'À faire'],
          roleIds,
        })
      await open('À faire', 'En cours')
      await open('En cours', 'Terminé')
      await open('À faire', 'Terminé', [adminRole.id])
      await transition(1, 'En cours')

      const refused = await transition(1, 'Terminé', { confirmSubtasks: true })

      expect(refused.status).toBe(409)
      expect(refused.body).toMatchObject({
        reason: 'subtasks_not_done',
        openSubtasks: 1,
        cascade: false,
      })
      expect((await get(1)).status.name).toBe('En cours')
    })

    it('le tableau applique la même règle à la carte déplacée', async () => {
      await seed()
      const parent = await ticket(context, world)
      await subtask(parent.id)
      const move = (extra: object = {}) =>
        send(context, world.lead, 'post', `${world.base}/board/move`, {
          issueId: parent.id,
          version: 1,
          statusId: world.statuses['Terminé'],
          ...extra,
        })

      const refused = await move()
      const confirmed = await move({ confirmSubtasks: true })

      expect(refused.body.reason).toBe('subtasks_not_done')
      expect(confirmed.status).toBe(200)
      expect((await get(2)).status.name).toBe('Terminé')
    })
  })

  describe('suppression', () => {
    it('refuse de supprimer un parent qui a des sous-tâches, accepte une sous-tâche', async () => {
      await seed()
      const parent = await ticket(context, world)
      const child = await subtask(parent.id)

      const refused = await send(context, world.admin, 'delete', issuePath(1))
      const removed = await send(context, world.admin, 'delete', issuePath(child.body.number))
      const parentRemoved = await send(context, world.admin, 'delete', issuePath(1))

      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('has_subtasks')
      expect(removed.status).toBe(204)
      expect(parentRemoved.status).toBe(204)
    })
  })

  describe('sprint et version', () => {
    it("une sous-tâche reçoit à sa création le sprint et la version de son parent, sauf si on en nomme d'autres", async () => {
      await seed()
      await enableSprints(context, world)
      const planned = await sprint(context, world, 'Sprint A')
      const other = await sprint(context, world, 'Sprint B')
      const version = (
        await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
      ).body
      const parent = await ticket(context, world, {
        sprintId: planned.id,
        fixVersionId: version.id,
      })

      const inherited = await subtask(parent.id)
      const chosen = await subtask(parent.id, { sprintId: other.id })
      const none = await subtask(parent.id, { sprintId: null, fixVersionId: null })

      expect(inherited.body).toMatchObject({
        sprint: { id: planned.id },
        fixVersion: { id: version.id },
      })
      expect(chosen.body.sprint.id).toBe(other.id)
      expect(none.body.sprint).toBeNull()
      expect(none.body.fixVersion).toBeNull()
    })

    it('déplacer le parent déplace les sous-tâches qui le suivaient, pas celles placées ailleurs', async () => {
      await seed()
      await enableSprints(context, world)
      const first = await sprint(context, world, 'Sprint A')
      const second = await sprint(context, world, 'Sprint B')
      const third = await sprint(context, world, 'Sprint C')
      const parent = await ticket(context, world, { sprintId: first.id })
      await subtask(parent.id)
      await subtask(parent.id, { sprintId: third.id })
      await subtask(parent.id, { sprintId: null })

      const moved = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        sprintId: second.id,
      })

      expect(moved.status).toBe(200)
      expect((await get(2)).sprint.id).toBe(second.id)
      expect((await get(3)).sprint.id).toBe(third.id)
      expect((await get(4)).sprint).toBeNull()
      expect(
        (await history(context, world, 2)).filter((row) => row.field === 'sprint'),
      ).toHaveLength(2)
    })

    it("l'ajout au sprint par la route des sprints et la version suivent la même règle", async () => {
      await seed()
      await enableSprints(context, world)
      const planned = await sprint(context, world, 'Sprint A')
      const version = (
        await send(context, world.lead, 'post', `${world.base}/versions`, { name: 'v1' })
      ).body
      const parent = await ticket(context, world)
      await subtask(parent.id)

      await send(context, world.lead, 'post', `${world.base}/sprints/${planned.id}/issues`, {
        issueIds: [parent.id],
      })
      await send(context, world.lead, 'patch', issuePath(1), {
        version: (await get(1)).version,
        fixVersionId: version.id,
      })

      expect(await get(2)).toMatchObject({
        sprint: { id: planned.id },
        fixVersion: { id: version.id },
      })
    })
  })

  describe('avancement des epics', () => {
    it("compte les points des sous-tâches seulement quand le ticket parent n'en a pas", async () => {
      await seed()
      const epic = await ticket(context, world, { typeId: world.types['Epic'] })
      const withPoints = await ticket(context, world, {
        typeId: world.types['Story'],
        parentId: epic.id,
        points: 5,
      })
      const without = await ticket(context, world, {
        typeId: world.types['Story'],
        parentId: epic.id,
      })
      await subtask(withPoints.id, { points: 2 })
      const done = await subtask(without.id, { points: 3 })
      await subtask(without.id, { points: 1 })
      await transition(done.body.number, 'Terminé')

      const epics = (await send(context, world.lead, 'get', `${world.base}/epics`)).body.epics

      expect(epics[0].progress).toMatchObject({ total: 2, points: { total: 9, done: 3 } })
    })
  })

  it('un lecteur peut lire les sous-tâches et un membre en créer, sans changer le reste', async () => {
    await seed()
    const parent = await ticket(context, world)

    const byMember = await createIssue(context, world, world.member, {
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
      title: 'Du membre',
    })
    const byViewer = await createIssue(context, world, world.viewer, {
      typeId: world.types['Sous-tâche'],
      parentId: parent.id,
    })

    expect(byMember.status).toBe(201)
    expect(byViewer.status).toBe(403)
  })
})
