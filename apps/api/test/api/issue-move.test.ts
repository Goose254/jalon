import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { DomainEvents } from '../../src/domain-events/domain-events.service.js'
import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { grantRole } from '../support/authz.js'
import { clearStoredFiles, pngBytes, textDoc, upload } from '../support/content.js'
import { send } from '../support/people.js'
import { enableSprints, history, sprint, ticket } from '../support/planning.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@move-a.example.test'
const OTHER = '@move-b.example.test'

describe('déplacement d un ticket dans un autre projet', () => {
  let context: AccountsContext
  let a: TicketWorld
  let b: TicketWorld

  beforeAll(async () => {
    context = await createAccountsApp()
  })

  afterAll(async () => {
    await context.app.close()
    await clearStoredFiles()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await purgeTickets(context, SUFFIX, ['MVA'])
    await purgeTickets(context, OTHER, ['MVB'])
    await flushTestValkey(context.valkey.client)
    await clearStoredFiles()
  })

  /**
   * Deux projets. Le responsable de A est aussi membre de B ; le membre de A ne lit pas B ; un observateur de B ne
   * lit pas A. Dans B, `Bug` s'appelle `Défaut` et `Examiner` s'appelle `Revue` : ni l'un ni l'autre n'a de
   * correspondance par le nom.
   */
  const seed = async (): Promise<void> => {
    a = await seedTicketWorld(context, SUFFIX, 'MVA')
    b = await seedTicketWorld(context, OTHER, 'MVB')
    await grantRole(context.prisma, { type: 'user', id: a.lead.id }, 'project-member', b.projectId)
    await send(context, b.admin, 'patch', `${b.base}/workflow/types/${b.types['Bug']}`, {
      name: 'Défaut',
    })
    await send(context, b.admin, 'patch', `${b.base}/workflow/statuses/${b.statuses['Examiner']}`, {
      name: 'Revue',
    })
  }
  const path = (number: number, suffix = ''): string => `${a.base}/issues/${number}${suffix}`
  const move = (number: number, body: object, who = a.lead) =>
    send(context, who, 'post', path(number, '/move'), { targetProjectId: b.projectId, ...body })
  const preview = (number: number, body: object = {}, who = a.lead) =>
    send(context, who, 'post', path(number, '/move/preview'), {
      targetProjectId: b.projectId,
      ...body,
    })
  const read = async (number: number) => (await send(context, a.lead, 'get', path(number))).body
  const toStatus = async (number: number, name: string): Promise<void> => {
    const issue = await read(number)
    const offered = (await send(context, a.lead, 'get', path(number, '/transitions'))).body
      .transitions as { id: string; toStatus: { name: string } }[]
    await send(context, a.lead, 'post', path(number, '/transitions'), {
      transitionId: offered.find((entry) => entry.toStatus.name === name)?.id,
      version: issue.version,
    })
  }

  describe('aperçu', () => {
    it('rend la correspondance sans rien écrire : par le nom, ou sans correspondance avec les choix du projet de destination', async () => {
      await seed()
      await ticket(context, a, { typeId: a.types['Bug'], title: 'Panne' })
      await toStatus(1, 'Examiner')

      const response = await preview(1)

      expect(response.status).toBe(200)
      expect(response.body.target).toMatchObject({ id: b.projectId, key: 'MVB' })
      expect(response.body.unmapped).toBe(true)
      expect(response.body.types[0]).toMatchObject({
        from: { name: 'Bug' },
        to: null,
        auto: false,
      })
      expect(
        response.body.types[0].candidates.map((entry: { name: string }) => entry.name),
      ).toEqual(['Story', 'Tâche', 'Défaut'])
      expect(response.body.statuses[0]).toMatchObject({ from: { name: 'Examiner' }, to: null })
      expect((await read(1)).key).toBe('MVA-1')
      expect(await context.prisma.issueRedirect.count()).toBe(0)
    })

    it('apparie par le nom sans intervention, et liste ce qui sera vidé ou laissé', async () => {
      await seed()
      await enableSprints(context, a)
      const planned = await sprint(context, a, 'Sprint A')
      const epic = await ticket(context, a, { typeId: a.types['Epic'] })
      await ticket(context, a, {
        typeId: a.types['Story'],
        parentId: epic.id,
        sprintId: planned.id,
      })

      const story = await preview(2)
      const epicPlan = await preview(1)

      expect(story.body.unmapped).toBe(false)
      expect(story.body.types[0]).toMatchObject({ to: { name: 'Story' }, auto: true })
      expect(story.body.cleared).toMatchObject({ sprint: 'Sprint A', epic: 'MVA-1' })
      expect(epicPlan.body.cleared.detachedChildren).toBe(1)
    })
  })

  describe('déplacement', () => {
    it("donne une nouvelle clé, garde l'identifiant, l'historique, les commentaires et les pièces jointes, et écrit le déplacement", async () => {
      await seed()
      const original = await ticket(context, a, { typeId: a.types['Bug'], title: 'Panne' })
      await toStatus(1, 'Examiner')
      await send(context, a.lead, 'post', path(1, '/comments'), { body: textDoc('Un mot') })
      await upload(context, a.lead, path(1, '/attachments'), {
        content: pngBytes('pixels'),
        filename: 'photo.png',
      })

      const response = await move(1, {
        version: (await read(1)).version,
        typeMap: { [a.types['Bug']]: b.types['Bug'] },
        statusMap: { [a.statuses['Examiner']]: b.statuses['Examiner'] },
      })

      expect(response.status).toBe(200)
      expect(response.body.issue).toMatchObject({
        id: original.id,
        key: 'MVB-1',
        number: 1,
        projectId: b.projectId,
        type: { name: 'Défaut' },
        status: { name: 'Revue' },
        parent: null,
        commentCount: 1,
        attachmentCount: 1,
      })
      const fields = (await history(context, b, 1)).map((row) => row.field)
      expect(fields).toEqual(expect.arrayContaining(['created', 'status', 'project', 'type']))
      const moved = (await history(context, b, 1)).find((row) => row.field === 'project')
      expect(moved).toMatchObject({
        before: { name: 'MVA-1' },
        after: { id: b.projectId, name: 'MVB-1' },
      })
      expect(
        (await send(context, b.lead, 'get', `${b.base}/issues/1/comments`)).body.comments,
      ).toHaveLength(1)
      expect((await send(context, a.lead, 'get', path(1))).body.key).toBe('MVB-1')
    })

    it("l'ancienne clé désigne le ticket pour qui lit le projet de destination, et le 404 habituel pour les autres", async () => {
      await seed()
      await ticket(context, a, { title: 'Tâche' })
      await move(1, { version: 1 })
      const asMember = (key: string) => send(context, a.member, 'get', `/api/issues/${key}`)

      const byKey = await send(context, a.lead, 'get', '/api/issues/MVA-1')
      const byPath = await send(context, a.lead, 'get', path(1))
      const sourceOnly = await asMember('MVA-1')
      const sourceOnlyPath = await send(context, a.member, 'get', path(1))
      const targetOnly = await send(context, b.member, 'get', '/api/issues/MVA-1')
      const newKey = await send(context, b.member, 'get', '/api/issues/MVB-1')
      const unknown = await send(context, a.lead, 'get', '/api/issues/MVA-99')

      expect(byKey.body).toMatchObject({ key: 'MVB-1', projectId: b.projectId })
      expect(byPath.status).toBe(200)
      expect(byPath.body.projectId).toBe(b.projectId)
      expect(sourceOnly.status).toBe(404)
      expect(sourceOnlyPath.status).toBe(404)
      expect(targetOnly.body.key).toBe('MVB-1')
      expect(newKey.status).toBe(200)
      expect(unknown.status).toBe(404)
      expect(sourceOnly.body).toEqual(unknown.body)
    })

    it('les anciennes clés citées dans un contenu se résolvent, et le numéro d origine n est pas réutilisé', async () => {
      await seed()
      await ticket(context, a, { title: 'Tâche' })
      await move(1, { version: 1 })

      const resolved = await send(context, b.lead, 'post', '/api/references/resolve', {
        keys: ['MVA-1'],
      })
      const next = await ticket(context, a, { title: 'Suivant' })

      expect(resolved.body.resolved).toEqual([expect.objectContaining({ key: 'MVB-1' })])
      expect(next.number).toBe(2)
    })

    it('les sous-tâches suivent leur parent avec une clé chacune ; le sprint, la version et l epic sont vidés', async () => {
      await seed()
      await enableSprints(context, a)
      const planned = await sprint(context, a, 'Sprint A')
      const version = (await send(context, a.lead, 'post', `${a.base}/versions`, { name: 'v1' }))
        .body
      const epic = await ticket(context, a, { typeId: a.types['Epic'] })
      const story = await ticket(context, a, {
        typeId: a.types['Story'],
        parentId: epic.id,
        sprintId: planned.id,
        fixVersionId: version.id,
      })
      await createIssue(context, a, a.lead, {
        typeId: a.types['Sous-tâche'],
        parentId: story.id,
        title: 'Détail',
      })

      const response = await move(2, { version: (await read(2)).version })

      expect(response.status).toBe(200)
      expect(response.body.issue).toMatchObject({
        key: 'MVB-1',
        parent: null,
        sprint: null,
        fixVersion: null,
        subtaskCount: 1,
      })
      expect(response.body.subtasks).toEqual([
        expect.objectContaining({
          key: 'MVB-2',
          parent: { id: story.id, key: 'MVB-1', number: 1, title: 'Un ticket' },
          sprint: null,
        }),
      ])
      const rows = await history(context, b, 1)
      expect(rows.map((row) => row.field)).toEqual(
        expect.arrayContaining(['sprint', 'fixVersion', 'parent', 'project']),
      )
    })

    it('un epic déplacé laisse ses enfants sur place, sans parent, avec une ligne d historique chacun', async () => {
      await seed()
      const epic = await ticket(context, a, { typeId: a.types['Epic'] })
      await ticket(context, a, { parentId: epic.id })

      const response = await move(1, { version: 1 })

      expect(response.status).toBe(200)
      expect((await read(2)).parent).toBeNull()
      expect((await history(context, a, 2)).map((row) => row.field)).toContain('parent')
    })

    it("liste les valeurs de champs absents du projet de destination et ne les abandonne qu'après confirmation", async () => {
      await seed()
      const field = (who: TicketWorld, body: object) =>
        send(context, who.admin, 'post', `${who.base}/fields`, body)
      await field(a, { name: 'Équipe', kind: 'text' })
      const kept = (await field(a, { name: 'Cible', kind: 'text' })).body
      await field(b, { name: 'Équipe', kind: 'text' })
      await ticket(context, a, { custom: { equipe: 'Alpha', [kept.key]: 'Perdue' } })

      const refused = await move(1, { version: 1 })
      const plan = await preview(1)
      const confirmed = await move(1, { version: 1, confirmDrops: true })

      expect(refused.status).toBe(409)
      expect(refused.body.reason).toBe('move_drops_values')
      expect(refused.body.dropped).toEqual([
        expect.objectContaining({ ticket: 'MVA-1', name: 'Cible', value: 'Perdue' }),
      ])
      expect(plan.body.tickets[0].dropped).toHaveLength(1)
      expect(confirmed.status).toBe(200)
      expect(confirmed.body.issue.custom).toEqual({ equipe: 'Alpha' })
      const entry = (await history(context, b, 1)).find((row) => row.field === 'project')
      expect(entry?.after).toMatchObject({
        dropped: [expect.objectContaining({ name: 'Cible', value: 'Perdue' })],
      })
    })

    it('les choix de liste se retrouvent par leur libellé', async () => {
      await seed()
      const make = async (who: TicketWorld, labels: string[]) => {
        const created = (
          await send(context, who.admin, 'post', `${who.base}/fields`, {
            name: 'Niveau',
            kind: 'select',
          })
        ).body
        for (const label of labels) {
          await send(context, who.admin, 'post', `${who.base}/fields/${created.id}/options`, {
            label,
          })
        }
        return created
      }
      const source = await make(a, ['Haut', 'Bas'])
      await make(b, ['Haut'])
      const options = (await send(context, a.admin, 'get', `${a.base}/fields`)).body.fields[0]
        .options
      await ticket(context, a, { custom: { [source.key]: options[0].id } })

      const response = await move(1, { version: 1 })

      expect(response.body.issue.custom[source.key]).toMatchObject({ label: 'Haut' })
    })

    it("refuse tant qu'un type ou un statut n'a pas de correspondance, avec le plan", async () => {
      await seed()
      await ticket(context, a, { typeId: a.types['Bug'] })

      const response = await move(1, { version: 1 })
      const badChoice = await move(1, {
        version: 1,
        typeMap: { [a.types['Bug']]: b.types['Epic'] },
      })

      expect(response.status).toBe(409)
      expect(response.body.reason).toBe('move_unmapped')
      expect(response.body.plan.types[0].to).toBeNull()
      expect(badChoice.status).toBe(409)
      expect((await read(1)).key).toBe('MVA-1')
    })

    it("n'a pas de watchers qui ne lisent pas le projet de destination ; garde les autres", async () => {
      await seed()
      await ticket(context, a, { title: 'Suivi' })
      await send(context, a.member, 'post', path(1, '/watchers'), {})
      await send(context, a.lead, 'post', path(1, '/watchers'), {})

      const response = await move(1, { version: 1 })

      expect(response.status).toBe(200)
      const watchers = (await send(context, b.lead, 'get', `${b.base}/issues/1/watchers`)).body
        .watchers as { id: string }[]
      expect(watchers.map((entry) => entry.id)).toContain(a.lead.id)
      expect(watchers.map((entry) => entry.id)).not.toContain(a.member.id)
    })

    it('est audité, et ne déclenche qu un événement de webhook par ticket', async () => {
      await seed()
      const original = await ticket(context, a, { title: 'Tâche' })
      const emit = vi.spyOn(context.app.get(DomainEvents), 'emit')

      await move(1, { version: 1 })

      expect(
        emit.mock.calls.map(([event]) => [
          event.name,
          'projectId' in event ? event.projectId : null,
        ]),
      ).toEqual([['issue.updated', b.projectId]])
      expect(
        await context.prisma.auditEvent.count({
          where: { action: 'issue.move', targetId: original.id },
        }),
      ).toBe(1)
    })
  })

  describe('droits et refus', () => {
    it('exige issue.move à la source (403 pour un membre), issue.create dans la destination (403), et cache une destination illisible (404)', async () => {
      await seed()
      await ticket(context, a, { title: 'Tâche' })
      await grantRole(
        context.prisma,
        { type: 'user', id: b.viewer.id },
        'project-lead',
        a.projectId,
      )

      const member = await move(1, { version: 1 }, a.member)
      const readOnlyTarget = await move(1, { version: 1 }, b.viewer)
      const hiddenTarget = await move(1, { version: 1 }, a.admin)
      const hidden = await send(context, a.lead, 'post', path(1, '/move'), {
        targetProjectId: '00000000-0000-7000-8000-000000000009',
        version: 1,
      })
      const sameProject = await send(context, a.lead, 'post', path(1, '/move'), {
        targetProjectId: a.projectId,
        version: 1,
      })

      expect(member.status).toBe(403)
      expect(readOnlyTarget.status).toBe(403)
      expect(hiddenTarget.status).toBe(404)
      expect(hidden.status).toBe(404)
      expect(hiddenTarget.body).toEqual(hidden.body)
      expect(sameProject.body.reason).toBe('move_same_project')
    })

    it('une sous-tâche ne se déplace pas seule : elle suit son parent', async () => {
      await seed()
      const parent = await ticket(context, a, { title: 'Parent' })
      await createIssue(context, a, a.lead, {
        typeId: a.types['Sous-tâche'],
        parentId: parent.id,
        title: 'Détail',
      })

      const alone = await move(2, { version: 1 })

      expect(alone.status).toBe(409)
      expect(alone.body.reason).toBe('move_subtask')
    })

    it('une version périmée répond 409 avec le ticket courant, un corps invalide 400', async () => {
      await seed()
      await ticket(context, a, { title: 'Tâche' })

      const stale = await move(1, { version: 9 })
      const invalid = await send(context, a.lead, 'post', path(1, '/move'), { version: 1 })

      expect(stale.status).toBe(409)
      expect(stale.body.reason).toBe('stale')
      expect(invalid.status).toBe(400)
    })

    it('un ticket dans un sprint clos ne se déplace pas', async () => {
      await seed()
      await enableSprints(context, a)
      const planned = await sprint(context, a, 'Sprint A')
      await ticket(context, a, { sprintId: planned.id })
      await send(context, a.lead, 'post', `${a.base}/sprints/${planned.id}/start`, {
        startDate: '2027-01-01',
        endDate: '2027-01-14',
      })
      await send(context, a.lead, 'post', `${a.base}/sprints/${planned.id}/complete`, {
        moveTo: 'backlog',
      })
      await context.prisma.issue.updateMany({ data: { sprintId: planned.id } })

      const response = await move(1, { version: (await read(1)).version })

      expect(response.status).toBe(409)
      expect(response.body.reason).toBe('sprint_closed')
    })
  })
})
