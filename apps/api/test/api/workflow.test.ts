import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { RoleRepo } from '../../src/authz/role.repo.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@workflow.example.test'
const KEYS = ['WFA', 'WFB']

type Status = { id: string; name: string; category: string; position: number; issueCount: number }

describe('workflow : types, statuts et transitions', () => {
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
    await context.prisma.role.deleteMany({
      where: { isSystem: false, name: { startsWith: 'Suite ' } },
    })
    await flushTestValkey(context.valkey.client)
  })

  const seed = async (): Promise<void> => {
    world = await seedTicketWorld(context, SUFFIX, 'WFA')
  }
  const wf = (suffix = ''): string => `${world.base}/workflow${suffix}`
  const get = async (): Promise<{
    types: { id: string; name: string; isEpic: boolean; isSubtask?: boolean; issueCount: number }[]
    statuses: Status[]
    transitions: {
      id: string
      name: string
      fromStatusId: string | null
      toStatusId: string
      roleIds: string[]
    }[]
  }> => (await send(context, world.admin, 'get', wf())).body
  const auditCount = (action: string): Promise<number> =>
    context.prisma.auditEvent.count({
      where: { action, data: { path: ['projectId'], equals: world.projectId } },
    })

  describe('lecture et valeurs par défaut', () => {
    it('un projet neuf a ses cinq types, ses quatre statuts et un passage libre par statut', async () => {
      await seed()

      const workflow = await get()

      expect(workflow.types.map((type) => [type.name, type.isEpic])).toEqual([
        ['Epic', true],
        ['Story', false],
        ['Tâche', false],
        ['Bug', false],
        ['Sous-tâche', false],
      ])
      expect(workflow.types.find((type) => type.name === 'Sous-tâche')).toMatchObject({
        isSubtask: true,
        issueCount: 0,
      })
      expect(workflow.statuses.map((status) => [status.name, status.category])).toEqual([
        ['À faire', 'todo'],
        ['En cours', 'in_progress'],
        ['Examiner', 'in_progress'],
        ['Terminé', 'done'],
      ])
      expect(workflow.transitions).toHaveLength(4)
      for (const transition of workflow.transitions) {
        expect(transition).toMatchObject({ fromStatusId: null, roleIds: [] })
      }
      expect(workflow.transitions.map((transition) => transition.toStatusId).sort()).toEqual(
        workflow.statuses.map((status) => status.id).sort(),
      )
    })

    it('un lecteur lit le workflow, un membre ne le gère pas (403), un inconnu ne le voit pas (404)', async () => {
      await seed()

      const read = await send(context, world.viewer, 'get', wf())
      const write = await send(context, world.member, 'post', wf('/statuses'), {
        name: 'X',
        category: 'todo',
      })
      const hidden = await send(context, world.outsider, 'get', wf())

      expect([read.status, write.status, hidden.status]).toEqual([200, 403, 404])
    })
  })

  describe('statuts', () => {
    it('crée, renomme, change de catégorie et réordonne, avec un nom unique par projet', async () => {
      await seed()

      const created = await send(context, world.admin, 'post', wf('/statuses'), {
        name: 'Bloqué',
        category: 'in_progress',
        position: 1,
      })
      const renamed = await send(
        context,
        world.admin,
        'patch',
        wf(`/statuses/${created.body.id}`),
        {
          name: 'En attente',
          category: 'todo',
        },
      )
      const moved = await send(context, world.admin, 'patch', wf(`/statuses/${created.body.id}`), {
        position: 0,
      })
      const taken = await send(context, world.admin, 'post', wf('/statuses'), {
        name: 'En cours',
        category: 'todo',
      })
      const clash = await send(context, world.admin, 'patch', wf(`/statuses/${created.body.id}`), {
        name: 'Terminé',
      })

      expect(created.status).toBe(201)
      expect(renamed.body).toMatchObject({ name: 'En attente', category: 'todo' })
      expect(moved.body.position).toBe(0)
      expect([taken.status, clash.status]).toEqual([409, 409])
      expect(taken.body.reason).toBe('name_taken')
      const order = (await get()).statuses.map((status) => [status.name, status.position])
      expect(order).toEqual([
        ['En attente', 0],
        ['À faire', 1],
        ['En cours', 2],
        ['Examiner', 3],
        ['Terminé', 4],
      ])
    })

    it('refuse un corps invalide (400) et un statut inconnu (404)', async () => {
      await seed()

      const results = await Promise.all([
        send(context, world.admin, 'post', wf('/statuses'), { name: '', category: 'todo' }),
        send(context, world.admin, 'post', wf('/statuses'), { name: 'X', category: 'autre' }),
        send(context, world.admin, 'patch', wf('/statuses/00000000-0000-7000-8000-000000000009'), {
          name: 'Y',
        }),
        send(context, world.admin, 'patch', wf(`/statuses/${world.statuses['À faire']}`), {}),
        send(context, world.admin, 'delete', wf('/statuses/00000000-0000-7000-8000-000000000009')),
      ])

      expect(results.map((response) => response.status)).toEqual([400, 400, 404, 400, 404])
    })

    it("supprimer un statut occupé demande une destination ; les tickets y passent avec une ligne d'historique chacun", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'A' })
      await createIssue(context, world, world.member, { title: 'B' })
      const target = world.statuses['En cours']
      const todo = world.statuses['À faire']

      const without = await send(context, world.admin, 'delete', wf(`/statuses/${todo}`))
      const self = await send(
        context,
        world.admin,
        'delete',
        wf(`/statuses/${todo}?moveTo=${todo}`),
      )
      const unknown = await send(
        context,
        world.admin,
        'delete',
        wf(`/statuses/${todo}?moveTo=00000000-0000-7000-8000-000000000009`),
      )
      const done = await send(
        context,
        world.admin,
        'delete',
        wf(`/statuses/${todo}?moveTo=${target}`),
      )

      expect(without.status).toBe(409)
      expect(without.body.reason).toBe('status_in_use')
      expect([self.status, unknown.status]).toEqual([400, 400])
      expect(done.status).toBe(204)
      for (const number of [1, 2]) {
        const issue = await send(context, world.member, 'get', `${world.base}/issues/${number}`)
        expect(issue.body).toMatchObject({ status: { id: target }, version: 2 })
        const history = (
          await send(context, world.member, 'get', `${world.base}/issues/${number}/history`)
        ).body.changes
        expect(history.at(-1)).toMatchObject({
          field: 'status',
          before: { id: todo, name: 'À faire' },
          after: { id: target, name: 'En cours' },
          actor: { id: world.admin.id },
        })
      }
      expect(await auditCount('workflow.status_delete')).toBe(1)
    })

    it('un statut vide se supprime ; ses transitions partent avec lui', async () => {
      await seed()
      const examine = world.statuses['Examiner']

      const deleted = await send(context, world.admin, 'delete', wf(`/statuses/${examine}`))

      expect(deleted.status).toBe(204)
      const workflow = await get()
      expect(workflow.statuses.map((status) => status.name)).not.toContain('Examiner')
      expect(workflow.transitions).toHaveLength(3)
      expect(workflow.statuses.map((status) => status.position)).toEqual([0, 1, 3])
    })

    it('un passage qui part du statut supprimé disparaît aussi', async () => {
      await seed()
      const created = await send(context, world.admin, 'post', wf('/transitions'), {
        name: 'Relire',
        fromStatusId: world.statuses['Examiner'],
        toStatusId: world.statuses['Terminé'],
      })

      await send(context, world.admin, 'delete', wf(`/statuses/${world.statuses['Examiner']}`))

      expect(created.status).toBe(201)
      expect((await get()).transitions.map((transition) => transition.id)).not.toContain(
        created.body.id,
      )
    })

    it('le dernier statut de la catégorie terminée et le dernier statut du projet ne se suppriment pas', async () => {
      await seed()
      const doneId = world.statuses['Terminé']

      const lastDone = await send(context, world.admin, 'delete', wf(`/statuses/${doneId}`))
      const demote = await send(context, world.admin, 'patch', wf(`/statuses/${doneId}`), {
        category: 'todo',
      })
      for (const name of ['À faire', 'En cours', 'Examiner'] as const) {
        expect(
          (await send(context, world.admin, 'delete', wf(`/statuses/${world.statuses[name]}`)))
            .status,
        ).toBe(204)
      }
      const lastOverall = await send(context, world.admin, 'delete', wf(`/statuses/${doneId}`))

      expect(lastDone.body.reason).toBe('last_done_status')
      expect(demote.body.reason).toBe('last_done_status')
      expect(lastOverall.status).toBe(409)
      expect(lastOverall.body.reason).toBe('last_status')
    })

    it('un second statut terminé libère le premier', async () => {
      await seed()
      const second = await send(context, world.admin, 'post', wf('/statuses'), {
        name: 'Abandonné',
        category: 'done',
      })

      const removed = await send(
        context,
        world.admin,
        'delete',
        wf(`/statuses/${world.statuses['Terminé']}`),
      )

      expect([second.status, removed.status]).toEqual([201, 204])
    })

    it('des créations de tickets simultanées à la suppression de leur statut ne laissent aucun ticket dans un statut absent', async () => {
      await seed()
      await createIssue(context, world, world.member)

      const responses = await Promise.all([
        send(
          context,
          world.admin,
          'delete',
          wf(`/statuses/${world.statuses['À faire']}?moveTo=${world.statuses['En cours']}`),
        ),
        ...Array.from({ length: 8 }, (_, index) =>
          createIssue(context, world, world.member, { title: `C${index}` }),
        ),
      ])

      expect(responses[0]?.status).toBe(204)
      expect(responses.slice(1).map((response) => response.status)).toEqual(Array(8).fill(201))
      const known = new Set((await get()).statuses.map((status) => status.id))
      const issues = await context.prisma.issue.findMany({ where: { projectId: world.projectId } })
      expect(issues).toHaveLength(9)
      for (const issue of issues) {
        expect(known.has(issue.statusId)).toBe(true)
      }
    })
  })

  describe('transitions', () => {
    it('crée, modifie et supprime ; ses rôles sont des rôles de projet existants', async () => {
      await seed()
      const lead = (
        await context.prisma.role.findUniqueOrThrow({ where: { slug: 'project-lead' } })
      ).id
      const instance = (
        await context.prisma.role.findUniqueOrThrow({ where: { slug: 'instance-admin' } })
      ).id
      const body = {
        name: 'Valider',
        fromStatusId: world.statuses['Examiner'],
        toStatusId: world.statuses['Terminé'],
      }

      const created = await send(context, world.admin, 'post', wf('/transitions'), {
        ...body,
        roleIds: [lead],
      })
      const wrongScope = await send(context, world.admin, 'post', wf('/transitions'), {
        ...body,
        roleIds: [instance],
      })
      const unknownRole = await send(context, world.admin, 'post', wf('/transitions'), {
        ...body,
        roleIds: ['00000000-0000-7000-8000-000000000009'],
      })
      const updated = await send(
        context,
        world.admin,
        'patch',
        wf(`/transitions/${created.body.id}`),
        {
          name: 'Clore',
          fromStatusId: null,
          roleIds: [],
        },
      )
      const wrongScopeUpdate = await send(
        context,
        world.admin,
        'patch',
        wf(`/transitions/${created.body.id}`),
        {
          roleIds: [instance],
        },
      )
      const removed = await send(
        context,
        world.admin,
        'delete',
        wf(`/transitions/${created.body.id}`),
      )
      const again = await send(
        context,
        world.admin,
        'delete',
        wf(`/transitions/${created.body.id}`),
      )

      expect(created.body).toMatchObject({ ...body, roleIds: [lead] })
      expect([wrongScope.status, unknownRole.status, wrongScopeUpdate.status]).toEqual([
        400, 400, 400,
      ])
      expect(updated.body).toMatchObject({ name: 'Clore', fromStatusId: null, roleIds: [] })
      expect([removed.status, again.status]).toEqual([204, 404])
      expect(await auditCount('workflow.transition_create')).toBe(1)
      expect(await auditCount('workflow.transition_update')).toBe(1)
      expect(await auditCount('workflow.transition_delete')).toBe(1)
    })

    it("refuse un statut qui n'est pas du projet", async () => {
      await seed()
      const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'WFB')

      const foreign = await send(context, world.admin, 'post', wf('/transitions'), {
        name: 'X',
        fromStatusId: null,
        toStatusId: other.statuses['Terminé'],
      })
      const foreignUpdate = await send(
        context,
        world.admin,
        'patch',
        wf(`/transitions/${(await get()).transitions[0]?.id}`),
        {
          toStatusId: other.statuses['Terminé'],
        },
      )

      expect([foreign.status, foreignUpdate.status]).toEqual([400, 400])
    })

    it("un rôle cité par une transition ne peut plus être supprimé : sans lui, le passage s'ouvrirait à tous", async () => {
      await seed()
      const custom = await context.prisma.role.create({
        data: {
          slug: 'suite-wf-role',
          name: 'Suite rôle',
          scope: 'project',
          keys: ['project.read'],
        },
      })
      await send(context, world.admin, 'post', wf('/transitions'), {
        name: 'Restreint',
        fromStatusId: null,
        toStatusId: world.statuses['Terminé'],
        roleIds: [custom.id],
      })

      expect(await new RoleRepo(context.prisma).deleteCustom(custom.id)).toBe('in_use')
    })
  })

  describe('types', () => {
    it('crée, modifie, supprime ; un nom est unique par projet', async () => {
      await seed()

      const created = await send(context, world.admin, 'post', wf('/types'), {
        name: 'Incident',
        icon: 'bug',
        color: 'red',
      })
      const taken = await send(context, world.admin, 'post', wf('/types'), { name: 'Bug' })
      const renamed = await send(context, world.admin, 'patch', wf(`/types/${created.body.id}`), {
        name: 'Panne',
        isEpic: true,
      })
      const clash = await send(context, world.admin, 'patch', wf(`/types/${created.body.id}`), {
        name: 'Story',
      })
      const removed = await send(context, world.admin, 'delete', wf(`/types/${created.body.id}`))

      expect(created.body).toMatchObject({ name: 'Incident', isEpic: false, issueCount: 0 })
      expect([taken.status, clash.status]).toEqual([409, 409])
      expect(taken.body.reason).toBe('name_taken')
      expect(renamed.body).toMatchObject({ name: 'Panne', isEpic: true })
      expect(removed.status).toBe(204)
      expect(await auditCount('workflow.type_create')).toBe(1)
      expect(await auditCount('workflow.type_update')).toBe(1)
      expect(await auditCount('workflow.type_delete')).toBe(1)
    })

    it("un type utilisé ne se supprime pas, et un epic qui a des enfants cesse difficilement de l'être", async () => {
      await seed()
      const epic = await createIssue(context, world, world.lead, { typeId: world.types['Epic'] })
      await createIssue(context, world, world.lead, { parentId: epic.body.id })

      const inUse = await send(context, world.admin, 'delete', wf(`/types/${world.types['Tâche']}`))
      const demote = await send(
        context,
        world.admin,
        'patch',
        wf(`/types/${world.types['Epic']}`),
        { isEpic: false },
      )

      expect(inUse.status).toBe(409)
      expect(inUse.body.reason).toBe('type_in_use')
      expect(demote.status).toBe(409)
      expect(demote.body.reason).toBe('epic_has_children')
      expect((await get()).types.find((type) => type.name === 'Tâche')?.issueCount).toBe(1)
    })
  })

  describe('audit', () => {
    it('consigne chaque écriture du workflow au niveau du projet', async () => {
      await seed()

      await send(context, world.admin, 'post', wf('/statuses'), {
        name: 'Bloqué',
        category: 'todo',
      })
      const status = (await get()).statuses.find((entry) => entry.name === 'Bloqué')
      await send(context, world.admin, 'patch', wf(`/statuses/${status?.id}`), { name: 'En pause' })
      await send(context, world.admin, 'delete', wf(`/statuses/${status?.id}`))

      expect(await auditCount('workflow.status_create')).toBe(1)
      expect(await auditCount('workflow.status_update')).toBe(1)
      expect(await auditCount('workflow.status_delete')).toBe(1)
      const event = await context.prisma.auditEvent.findFirstOrThrow({
        where: {
          action: 'workflow.status_create',
          data: { path: ['projectId'], equals: world.projectId },
        },
      })
      expect(event).toMatchObject({ actorId: world.admin.id, targetType: 'issue_status' })
      expect(event.data).toMatchObject({ projectId: world.projectId, name: 'Bloqué' })
    })
  })
})
