import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { createAccountsApp } from '../support/accounts.js'
import type { AccountsContext } from '../support/accounts.js'
import { send } from '../support/people.js'
import { createIssue, purgeTickets, seedTicketWorld } from '../support/tickets.js'
import type { TicketWorld } from '../support/tickets.js'
import { flushTestValkey } from '../support/valkey-test.js'

const SUFFIX = '@issues.example.test'
const KEYS = ['ISA', 'ISB']

/** Un document riche d'un paragraphe de texte. */
const paragraphDocument = (text: string): object => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
})

describe('tickets : création, lecture, modification, suppression', () => {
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

  const seed = async (): Promise<TicketWorld> => {
    world = await seedTicketWorld(context, SUFFIX, 'ISA')

    return world
  }
  const issuePath = (number: number, suffix = ''): string =>
    `${world.base}/issues/${number}${suffix}`

  describe('création', () => {
    it('numérote à partir de 1, met le ticket dans le premier statut à faire et écrit une ligne de création', async () => {
      await seed()

      const created = await createIssue(context, world, world.member, {
        title: '  Premier  ',
        priority: 'high',
        dueDate: '2027-03-01',
      })

      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({
        key: 'ISA-1',
        number: 1,
        title: 'Premier',
        priority: 'high',
        dueDate: '2027-03-01',
        version: 1,
        description: null,
        assignee: null,
        parent: null,
        labels: [],
        custom: {},
        status: { id: world.statuses['À faire'], category: 'todo' },
        type: { id: world.types['Tâche'], isEpic: false },
        reporter: { id: world.member.id },
      })
      const history = await send(context, world.member, 'get', issuePath(1, '/history'))
      expect(history.body.changes).toHaveLength(1)
      expect(history.body.changes[0]).toMatchObject({
        field: 'created',
        before: null,
        actor: { id: world.member.id, displayName: 'member' },
      })
    })

    it('refuse un lecteur (403), un inconnu du projet (404) et un corps invalide (400)', async () => {
      await seed()

      expect((await createIssue(context, world, world.viewer)).status).toBe(403)
      expect((await createIssue(context, world, world.outsider)).status).toBe(404)
      for (const body of [
        { title: '' },
        { title: 'x'.repeat(256) },
        { priority: 'urgent' },
        { dueDate: '2027-13-40' },
        { typeId: 'pas-un-uuid' },
        { surplus: true },
        { description: 'texte' },
        { description: [] },
      ]) {
        expect(
          (await createIssue(context, world, world.member, body)).status,
          JSON.stringify(body),
        ).toBe(400)
      }
      expect(
        (
          await createIssue(context, world, world.member, {
            typeId: '00000000-0000-7000-8000-000000000009',
          })
        ).status,
      ).toBe(400)
    })

    it('bloque une description trop grosse et garde telle quelle une description acceptée', async () => {
      await seed()
      const document = paragraphDocument('Bonjour')

      const tooBig = await createIssue(context, world, world.member, {
        description: paragraphDocument('x'.repeat(70_000)),
      })
      const ok = await createIssue(context, world, world.member, { description: document })

      expect(tooBig.status).toBe(400)
      expect(ok.status).toBe(201)
      expect(ok.body.description).toEqual(document)
    })

    it('donne des numéros distincts à des créations simultanées, sans réemploi après une suppression', async () => {
      await seed()

      const responses = await Promise.all(
        Array.from({ length: 30 }, (_, index) =>
          createIssue(context, world, world.member, { title: `Ticket ${index}` }),
        ),
      )

      expect(responses.map((response) => response.status)).toEqual(Array(30).fill(201))
      const numbers = responses
        .map((response) => response.body.number as number)
        .sort((a, b) => a - b)
      expect(numbers).toEqual(Array.from({ length: 30 }, (_, index) => index + 1))
      expect((await send(context, world.admin, 'delete', issuePath(30))).status).toBe(204)
      const next = await createIssue(context, world, world.member)
      expect(next.body.number).toBe(31)
    })

    it("un ticket refusé (type d'un autre projet) ne consomme aucun numéro", async () => {
      await seed()
      const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'ISB')

      const refused = await createIssue(context, world, world.member, {
        typeId: other.types['Bug'],
      })
      const accepted = await createIssue(context, world, world.member)

      expect(refused.status).toBe(400)
      expect(accepted.body.number).toBe(1)
    })

    it('désigner un autre responsable demande issue.assign, soi-même non ; un responsable doit lire le projet', async () => {
      await seed()

      const other = await createIssue(context, world, world.member, { assigneeId: world.lead.id })
      const self = await createIssue(context, world, world.member, { assigneeId: world.member.id })
      const byLead = await createIssue(context, world, world.lead, { assigneeId: world.member.id })
      const stranger = await createIssue(context, world, world.lead, {
        assigneeId: world.outsider.id,
      })

      expect([other.status, self.status, byLead.status, stranger.status]).toEqual([
        403, 201, 201, 400,
      ])
      expect(self.body.assignee).toEqual({
        id: world.member.id,
        displayName: 'member',
        kind: 'person',
        avatar: { kind: 'initials' },
      })
    })
  })

  describe('lecture et liste', () => {
    it('lit un ticket par son numéro ; un numéro absent ou mal formé est un 404 simple', async () => {
      await seed()
      await createIssue(context, world, world.member)

      expect((await send(context, world.viewer, 'get', issuePath(1))).status).toBe(200)
      for (const number of ['2', '0', '-1', 'abc', '1.5', '99999999999']) {
        const response = await send(context, world.viewer, 'get', `${world.base}/issues/${number}`)
        expect(response.status, number).toBe(404)
        expect(response.body).toEqual({ statusCode: 404, message: 'Introuvable.' })
      }
    })

    it('résout une clé PROJ-n en ticket', async () => {
      await seed()
      const created = await createIssue(context, world, world.member)

      const resolved = await send(context, world.viewer, 'get', '/api/issues/ISA-1')

      expect(resolved.status).toBe(200)
      expect(resolved.body).toMatchObject({
        id: created.body.id,
        projectId: world.projectId,
        number: 1,
      })
    })

    it('pagine par curseur, du plus récent au plus ancien, avec un plafond de 100', async () => {
      await seed()
      for (let index = 0; index < 5; index += 1) {
        await createIssue(context, world, world.member, { title: `T${index}` })
      }

      const first = await send(context, world.viewer, 'get', `${world.base}/issues?limit=2`)
      const second = await send(
        context,
        world.viewer,
        'get',
        `${world.base}/issues?limit=2&cursor=${first.body.nextCursor}`,
      )
      const last = await send(
        context,
        world.viewer,
        'get',
        `${world.base}/issues?limit=2&cursor=${second.body.nextCursor}`,
      )

      const titles = (response: { body: { issues: { title: string }[] } }): string[] =>
        response.body.issues.map((issue) => issue.title)
      expect(titles(first)).toEqual(['T4', 'T3'])
      expect(titles(second)).toEqual(['T2', 'T1'])
      expect(titles(last)).toEqual(['T0'])
      expect(last.body.nextCursor).toBeNull()
      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues?limit=101`)).status,
      ).toBe(400)
      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues?limit=100`)).status,
      ).toBe(200)
      expect(
        (await send(context, world.viewer, 'get', `${world.base}/issues?cursor=abc`)).status,
      ).toBe(400)
    })

    it('filtre par statut, type, responsable et texte du titre, dans le projet seulement', async () => {
      await seed()
      const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'ISB')
      await createIssue(context, other, other.member, { title: 'Facture ailleurs' })
      await createIssue(context, world, world.member, {
        title: 'Facture client',
        assigneeId: world.member.id,
      })
      await createIssue(context, world, world.member, {
        title: 'Réunion',
        typeId: world.types['Bug'],
      })
      await send(context, world.lead, 'post', issuePath(2, '/transitions'), {
        transitionId: (
          await send(context, world.lead, 'get', issuePath(2, '/transitions'))
        ).body.transitions.find((entry: { name: string }) => entry.name === 'En cours').id,
        version: 1,
      })
      const list = async (query: string): Promise<string[]> =>
        (await send(context, world.viewer, 'get', `${world.base}/issues?${query}`)).body.issues.map(
          (issue: { title: string }) => issue.title,
        )

      expect(await list('q=FACTURE')).toEqual(['Facture client'])
      expect(await list(`type=${world.types['Bug']}`)).toEqual(['Réunion'])
      expect(await list(`assignee=${world.member.id}`)).toEqual(['Facture client'])
      expect(await list('assignee=none')).toEqual(['Réunion'])
      expect(await list(`status=${world.statuses['En cours']}`)).toEqual(['Réunion'])
      expect(await list('')).toEqual(['Réunion', 'Facture client'])
    })
  })

  describe('modification', () => {
    it('le déclarant modifie son ticket : la version monte et chaque champ laisse une ligne avant/après', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Avant' })

      const patched = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        title: 'Après',
        priority: 'low',
        dueDate: '2027-01-02',
      })

      expect(patched.status).toBe(200)
      expect(patched.body).toMatchObject({ title: 'Après', priority: 'low', version: 2 })
      const history = await send(context, world.member, 'get', issuePath(1, '/history'))
      const rows = history.body.changes.slice(1)
      expect(rows.map((row: { field: string }) => row.field)).toEqual([
        'title',
        'priority',
        'dueDate',
      ])
      expect(rows[0]).toMatchObject({
        before: 'Avant',
        after: 'Après',
        actor: { id: world.member.id },
      })
      expect(rows[2]).toMatchObject({ before: null, after: '2027-01-02' })
    })

    it('la description est stockée des deux côtés dans le changement', async () => {
      await seed()
      const first = paragraphDocument('un')
      const second = paragraphDocument('deux')
      await createIssue(context, world, world.member, { description: first })

      await send(context, world.member, 'patch', issuePath(1), { version: 1, description: second })
      await send(context, world.member, 'patch', issuePath(1), { version: 2, description: null })

      const rows = (await send(context, world.member, 'get', issuePath(1, '/history'))).body.changes
      expect(rows[1]).toMatchObject({ field: 'description', before: first, after: second })
      expect(rows[2]).toMatchObject({ field: 'description', before: second, after: null })
    })

    it('issue.edit.own ne couvre que les tickets dont on est le déclarant ou le responsable ; issue.edit.any couvre tous', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'À member' })
      await createIssue(context, world, world.lead, {
        title: 'À lead',
        assigneeId: world.otherMember.id,
      })

      const foreign = await send(context, world.member, 'patch', issuePath(2), {
        version: 1,
        title: 'X',
      })
      const asAssignee = await send(context, world.otherMember, 'patch', issuePath(2), {
        version: 1,
        title: 'Y',
      })
      const lead = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        title: 'Z',
      })
      const viewer = await send(context, world.viewer, 'patch', issuePath(1), {
        version: 2,
        title: 'W',
      })
      const outsider = await send(context, world.outsider, 'patch', issuePath(1), {
        version: 2,
        title: 'W',
      })

      expect([
        foreign.status,
        asAssignee.status,
        lead.status,
        viewer.status,
        outsider.status,
      ]).toEqual([403, 200, 200, 403, 404])
    })

    it("l'assignation se vérifie champ par champ : un refus sur le responsable n'écrit rien du reste", async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Avant' })

      const refused = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        title: 'Après',
        assigneeId: world.lead.id,
      })
      const self = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        title: 'Après',
        assigneeId: world.member.id,
      })
      const byLead = await send(context, world.lead, 'patch', issuePath(1), {
        version: 2,
        assigneeId: world.otherMember.id,
      })
      const unassign = await send(context, world.member, 'patch', issuePath(1), {
        version: 3,
        assigneeId: null,
      })

      expect(refused.status).toBe(403)
      expect(self.status).toBe(200)
      expect(self.body).toMatchObject({
        title: 'Après',
        version: 2,
        assignee: { id: world.member.id },
      })
      expect(byLead.status).toBe(200)
      expect(unassign.status).toBe(403)
    })

    it("s'assigner un ticket qu'on ne peut pas modifier est refusé, même à soi-même", async () => {
      await seed()
      await createIssue(context, world, world.lead, { title: 'À lead' })

      const response = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        assigneeId: world.member.id,
      })

      expect(response.status).toBe(403)
    })

    it('un responsable doit être un compte actif qui lit le projet', async () => {
      await seed()
      await createIssue(context, world, world.lead)

      const outsider = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        assigneeId: world.outsider.id,
      })
      await context.prisma.user.update({
        where: { id: world.viewer.id },
        data: { status: 'deactivated' },
      })
      const inactive = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        assigneeId: world.viewer.id,
      })

      expect([outsider.status, inactive.status]).toEqual([400, 400])
    })

    it('une version périmée répond 409 stale avec le ticket courant, sans rien écrire', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'v1' })
      await send(context, world.member, 'patch', issuePath(1), { version: 1, title: 'v2' })

      const stale = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        title: 'v3',
      })

      expect(stale.status).toBe(409)
      expect(stale.body).toMatchObject({ reason: 'stale', current: { title: 'v2', version: 2 } })
      const history = await send(context, world.member, 'get', issuePath(1, '/history'))
      expect(history.body.changes).toHaveLength(2)
    })

    it('deux écritures simultanées de la même version : une seule passe', async () => {
      await seed()
      await createIssue(context, world, world.member)

      const responses = await Promise.all(
        Array.from({ length: 6 }, (_, index) =>
          send(context, world.member, 'patch', issuePath(1), {
            version: 1,
            title: `Titre ${index}`,
          }),
        ),
      )

      expect(responses.filter((response) => response.status === 200)).toHaveLength(1)
      expect(responses.filter((response) => response.status === 409)).toHaveLength(5)
      const current = await send(context, world.member, 'get', issuePath(1))
      expect(current.body.version).toBe(2)
    })

    it('une écriture sans différence ne change ni la version ni l’historique ; un corps sans champ est refusé', async () => {
      await seed()
      await createIssue(context, world, world.member, { title: 'Même', labels: ['a'] })

      const same = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        title: 'Même',
        labels: ['A'],
      })
      const empty = await send(context, world.member, 'patch', issuePath(1), { version: 1 })

      expect(same.status).toBe(200)
      expect(same.body.version).toBe(1)
      expect(empty.status).toBe(400)
      expect(
        (await send(context, world.member, 'get', issuePath(1, '/history'))).body.changes,
      ).toHaveLength(1)
    })
  })

  describe('parent', () => {
    it('seul un epic du projet peut être parent, et un seul niveau est permis', async () => {
      await seed()
      const epic = await createIssue(context, world, world.lead, {
        typeId: world.types['Epic'],
        title: 'E1',
      })
      const epic2 = await createIssue(context, world, world.lead, {
        typeId: world.types['Epic'],
        title: 'E2',
      })
      const task = await createIssue(context, world, world.lead, { title: 'T' })

      const notEpic = await createIssue(context, world, world.lead, { parentId: task.body.id })
      const child = await createIssue(context, world, world.lead, {
        parentId: epic.body.id,
        title: 'Enfant',
      })
      const grandChild = await createIssue(context, world, world.lead, { parentId: child.body.id })
      const self = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        parentId: epic.body.id,
      })
      const epicUnderEpic = await send(context, world.lead, 'patch', issuePath(2), {
        version: 1,
        parentId: epic.body.id,
      })
      const underChildEpic = await send(context, world.lead, 'patch', issuePath(3), {
        version: 1,
        parentId: epic2.body.id,
      })
      const withChildren = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        parentId: epic2.body.id,
      })

      expect(notEpic.status).toBe(409)
      expect(notEpic.body.reason).toBe('invalid_parent')
      expect(child.status).toBe(201)
      expect(child.body.parent).toMatchObject({ id: epic.body.id, key: 'ISA-1' })
      expect(grandChild.body.reason).toBe('invalid_parent')
      expect(self.body.reason).toBe('invalid_parent')
      expect(epicUnderEpic.status).toBe(200)
      expect(underChildEpic.body.reason).toBe('invalid_parent')
      expect(withChildren.body.reason).toBe('invalid_parent')
    })

    it("refuse un parent d'un autre projet, un cycle, et un epic qui a des enfants ne devient pas un autre type", async () => {
      await seed()
      const other = await seedTicketWorld(context, SUFFIX.replace('@', '2@'), 'ISB')
      const foreignEpic = await createIssue(context, other, other.lead, {
        typeId: other.types['Epic'],
      })
      const epic = await createIssue(context, world, world.lead, { typeId: world.types['Epic'] })
      await createIssue(context, world, world.lead, { parentId: epic.body.id })

      const foreign = await createIssue(context, world, world.lead, {
        parentId: foreignEpic.body.id,
      })
      const cycle = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        parentId: epic.body.id,
      })
      const retype = await send(context, world.lead, 'patch', issuePath(1), {
        version: 1,
        typeId: world.types['Story'],
      })

      expect(foreign.status).toBe(400)
      expect(cycle.body.reason).toBe('invalid_parent')
      expect(retype.status).toBe(409)
      expect(retype.body.reason).toBe('epic_has_children')
    })

    it('deux ticket qui se prennent pour parent en même temps ne forment jamais de cycle', async () => {
      await seed()
      const a = await createIssue(context, world, world.lead, { typeId: world.types['Epic'] })
      const b = await createIssue(context, world, world.lead, { typeId: world.types['Epic'] })

      const responses = await Promise.all([
        send(context, world.lead, 'patch', issuePath(1), { version: 1, parentId: b.body.id }),
        send(context, world.lead, 'patch', issuePath(2), { version: 1, parentId: a.body.id }),
      ])

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
    })

    it('supprimer un epic détache ses enfants et le consigne dans leur historique', async () => {
      await seed()
      const epic = await createIssue(context, world, world.lead, { typeId: world.types['Epic'] })
      await createIssue(context, world, world.lead, { parentId: epic.body.id })

      const deleted = await send(context, world.admin, 'delete', issuePath(1))

      expect(deleted.status).toBe(204)
      const child = await send(context, world.lead, 'get', issuePath(2))
      expect(child.body).toMatchObject({ parent: null, version: 2 })
      const history = (await send(context, world.lead, 'get', issuePath(2, '/history'))).body
        .changes
      expect(history.at(-1)).toMatchObject({
        field: 'parent',
        before: { id: epic.body.id, name: 'ISA-1' },
        after: null,
        actor: { id: world.admin.id },
      })
    })
  })

  describe('étiquettes', () => {
    it("rogne, ignore la casse, crée à la première utilisation et n'en garde qu'une par projet", async () => {
      await seed()

      const first = await createIssue(context, world, world.member, {
        labels: [' Front ', 'front', 'API'],
      })
      const second = await createIssue(context, world, world.member, { labels: ['FRONT'] })

      expect(first.body.labels).toEqual(['API', 'Front'])
      expect(second.body.labels).toEqual(['Front'])
      expect(await context.prisma.label.count({ where: { projectId: world.projectId } })).toBe(2)
    })

    it('plafonne à 20 par ticket, refuse une étiquette vide ou trop longue, et journalise le changement', async () => {
      await seed()
      const many = Array.from({ length: 21 }, (_, index) => `e${index}`)

      const tooMany = await createIssue(context, world, world.member, { labels: many })
      const atCap = await createIssue(context, world, world.member, { labels: many.slice(0, 20) })
      const blank = await createIssue(context, world, world.member, { labels: ['  '] })
      const long = await createIssue(context, world, world.member, { labels: ['x'.repeat(51)] })
      const changed = await send(context, world.member, 'patch', issuePath(1), {
        version: 1,
        labels: ['seule'],
      })

      expect([tooMany.status, atCap.status, blank.status, long.status]).toEqual([
        400, 201, 400, 400,
      ])
      expect(changed.body.labels).toEqual(['seule'])
      const history = (await send(context, world.member, 'get', issuePath(1, '/history'))).body
        .changes
      expect(history.at(-1)).toMatchObject({ field: 'labels', after: ['seule'] })
      expect(history.at(-1).before).toHaveLength(20)
    })

    it('des créations simultanées de la même étiquette ne la dupliquent pas', async () => {
      await seed()

      const responses = await Promise.all(
        Array.from({ length: 8 }, () =>
          createIssue(context, world, world.member, { labels: ['neuve'] }),
        ),
      )

      expect(responses.map((response) => response.status)).toEqual(Array(8).fill(201))
      expect(await context.prisma.label.count({ where: { projectId: world.projectId } })).toBe(1)
    })
  })

  describe('suppression et historique', () => {
    it('seul issue.delete supprime ; le ticket et son historique disparaissent', async () => {
      await seed()
      const created = await createIssue(context, world, world.member)

      const byMember = await send(context, world.member, 'delete', issuePath(1))
      const byLead = await send(context, world.lead, 'delete', issuePath(1))
      const byAdmin = await send(context, world.admin, 'delete', issuePath(1))
      const again = await send(context, world.admin, 'delete', issuePath(1))

      expect([byMember.status, byLead.status, byAdmin.status, again.status]).toEqual([
        403, 403, 204, 404,
      ])
      expect((await send(context, world.member, 'get', issuePath(1))).status).toBe(404)
      expect(await context.prisma.issueChange.count({ where: { issueId: created.body.id } })).toBe(
        0,
      )
    })

    it("l'historique va du plus ancien au plus récent, le nom de l'auteur est lu au moment de la requête", async () => {
      await seed()
      await createIssue(context, world, world.member)
      await send(context, world.lead, 'patch', issuePath(1), { version: 1, title: 'B' })
      await send(context, world.lead, 'patch', issuePath(1), { version: 2, title: 'C' })
      await context.prisma.user.update({
        where: { id: world.lead.id },
        data: { displayName: 'Renommée' },
      })

      const first = await send(context, world.member, 'get', issuePath(1, '/history?limit=2'))
      const rest = await send(
        context,
        world.member,
        'get',
        issuePath(1, `/history?limit=2&cursor=${first.body.nextCursor}`),
      )

      expect(first.body.changes.map((row: { field: string }) => row.field)).toEqual([
        'created',
        'title',
      ])
      expect(rest.body.changes.map((row: { after: string }) => row.after)).toEqual(['C'])
      expect(rest.body.nextCursor).toBeNull()
      expect(rest.body.changes[0].actor).toEqual({
        id: world.lead.id,
        displayName: 'Renommée',
        kind: 'person',
        avatar: { kind: 'initials' },
      })
      expect(
        (await send(context, world.member, 'get', issuePath(1, '/history?cursor=zz'))).status,
      ).toBe(400)
    })
  })
})
